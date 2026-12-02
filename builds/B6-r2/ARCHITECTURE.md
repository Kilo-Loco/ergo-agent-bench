# Architecture

This document describes the repository at commit `49943b5` (Flask `3.2.0.dev`).
Paths are relative to the repository root.

## 1. Request flow: entry point to response

Flask is a WSGI application. The object a WSGI server calls is a `Flask`
instance (`src/flask/app.py:108`), whose HTTP-facing behavior is implemented in
`Flask.wsgi_app`. The sans-io base class `App`
(`src/flask/sansio/app.py:60`) holds routing, configuration, and extension
state; `Flask` adds the WSGI request/response machinery.

At a glance:

```
WSGI server
  -> Flask.__call__                    src/flask/app.py:1679
  -> Flask.wsgi_app                    src/flask/app.py:1627
     -> AppContext.from_environ        src/flask/ctx.py:339
     -> ctx.push()                     src/flask/ctx.py:416
     -> Flask.full_dispatch_request    src/flask/app.py:1023
        -> preprocess_request          src/flask/app.py:1409
        -> dispatch_request            src/flask/app.py:993
           -> view function
        -> finalize_request            src/flask/app.py:1056
           -> make_response            src/flask/app.py:1267
           -> process_response         src/flask/app.py:1441
     -> response(environ, start_response)
     -> ctx.pop()                      src/flask/ctx.py:446
```

### 1.1 Entry point

A WSGI server calls the application object. `Flask.__call__`
(`src/flask/app.py:1679-1686`) delegates directly to `Flask.wsgi_app`
(`src/flask/app.py:1627-1677`). Middleware is expected to wrap `wsgi_app`, not
`__call__`, so the original `Flask` object remains available
(`src/flask/app.py:1630-1641`).

`wsgi_app` does four things:

1. Builds a request context: `ctx = self.request_context(environ)`
   (`src/flask/app.py:1653`).
2. Pushes it and dispatches: `ctx.push()` then
   `self.full_dispatch_request(ctx)` (`src/flask/app.py:1657-1658`).
3. Converts the returned `Response` into the WSGI result by calling
   `response(environ, start_response)` (`src/flask/app.py:1665`).
4. Pops the context in a `finally` block, passing any unhandled error to
   teardown (`src/flask/app.py:1666-1677`).

### 1.2 Context creation and URL binding

`Flask.request_context` (`src/flask/app.py:1562-1576`) delegates to
`AppContext.from_environ` (`src/flask/ctx.py:339-348`). That constructs the
request object with `app.request_class(environ)` (default `Request` from
`src/flask/wrappers.py:18`), attaches the app's JSON provider, and creates an
`AppContext`.

`AppContext.__init__` (`src/flask/ctx.py:300-337`) creates the per-context
`g` object, initializes session/request slots, and calls
`app.create_url_adapter(request)` (`src/flask/ctx.py:325-329`).
`Flask.create_url_adapter` (`src/flask/app.py:507-564`) applies
`TRUSTED_HOSTS`, binds the URL map to the request, and honors
`SERVER_NAME`, `APPLICATION_ROOT`, and `PREFERRED_URL_SCHEME` when building
URLs outside a request. An `HTTPException` during binding is stored on the
request as `routing_exception` (`src/flask/ctx.py:327-329`).

### 1.3 Pushing the context: session, then routing

`AppContext.push` (`src/flask/ctx.py:416-444`) sets the `flask.app_ctx`
context variable (`src/flask/ctx.py:433`, declared at
`src/flask/globals.py:40`), emits `appcontext_pushed`, opens the session
(`self._get_session()`, `src/flask/ctx.py:436-439`), and only then matches the
URL (`src/flask/ctx.py:441-444`). Opening the session first is deliberate: a
custom session backend or URL converter can use the request context.

`AppContext._get_session` (`src/flask/ctx.py:381-393`) calls
`session_interface.open_session` and falls back to a null session.
`AppContext.match_request` (`src/flask/ctx.py:405-414`) calls
`url_adapter.match(return_rule=True)` and stores `request.url_rule` and
`request.view_args`, or stores the routing exception on the request.

### 1.4 Dispatch

`Flask.full_dispatch_request` (`src/flask/app.py:1023-1054`) is the dispatch
pipeline:

1. Marks the first request and emits `request_started`
   (`src/flask/app.py:1034-1048`).
2. Calls `preprocess_request` (`src/flask/app.py:1049`), implemented at
   `src/flask/app.py:1409-1439`. It runs URL value preprocessors, then
   `before_request` functions for the app and active blueprints. The first
   non-`None` return short-circuits the view (`src/flask/app.py:1431-1437`).
3. If preprocessing returned `None`, calls `dispatch_request`
   (`src/flask/app.py:1050-1051`), implemented at
   `src/flask/app.py:993-1021`:
   - raises a stored routing exception via `raise_routing_exception`
     (`src/flask/app.py:1009-1010`, `src/flask/app.py:566-592`);
   - answers automatic `OPTIONS` via `make_default_options_response`
     (`src/flask/app.py:1014-1018`, `src/flask/app.py:1092-1106`);
   - otherwise calls `self.view_functions[rule.endpoint](**view_args)`
     (`src/flask/app.py:1020-1021`).
4. Any exception from steps 2-3 goes to `handle_user_exception`
   (`src/flask/app.py:1052-1053`).
5. Passes the view's return value to `finalize_request`
   (`src/flask/app.py:1054`).

Async views and callbacks are made synchronous by `ensure_sync`
(`src/flask/app.py:1108-1120`), which uses `async_to_sync`
(`src/flask/app.py:1122-1143`) and therefore requires the `asgiref` extra.

### 1.5 Exception handling

`Flask.handle_user_exception` (`src/flask/app.py:880-914`) handles exceptions
raised by preprocessing or the view:

- `BadRequestKeyError` may be marked to show the bad key in debug mode
  (`src/flask/app.py:901-904`).
- HTTP exceptions are delegated to `handle_http_exception`
  (`src/flask/app.py:906-907`), implemented at
  `src/flask/app.py:841-878`. Routing exceptions and exceptions with no code
  are returned unchanged; otherwise a registered handler is looked up.
- Other exceptions are looked up in the app/blueprint error handler registry
  (`src/flask/app.py:909-914`).

Handler lookup is `_find_error_handler`
(`src/flask/sansio/app.py:869-892`): blueprint-specific code, app code,
blueprint class handler, app class handler, walking the exception MRO.

Exceptions that escape dispatch entirely are handled by `Flask.handle_exception`
(`src/flask/app.py:916-971`), called from the `except` in `wsgi_app`
(`src/flask/app.py:1659-1661`). It emits `got_request_exception`
(`src/flask/app.py:949`), decides whether to propagate based on
`PROPAGATE_EXCEPTIONS` / testing / debug (`src/flask/app.py:950-961`), logs
otherwise (`src/flask/app.py:963`, `log_exception` at
`src/flask/app.py:973-991`), builds a 500 response, runs a 500 handler if
registered, and finalizes the response (`src/flask/app.py:964-971`).

### 1.6 Response finalization

`Flask.finalize_request` (`src/flask/app.py:1056-1090`) converts the view's
return value into a `Response` with `make_response`
(`src/flask/app.py:1078`), then runs `process_response` and emits
`request_finished` (`src/flask/app.py:1079-1083`). If finalization itself
fails while already handling an error, the failure is logged rather than
raised (`src/flask/app.py:1084-1089`).

`Flask.make_response` (`src/flask/app.py:1267-1407`) handles the supported
return types: strings/bytes/iterators become the response body, dicts/lists
become JSON, tuples supply status/headers, existing responses are reused or
coerced, and callables are invoked as WSGI applications.

`Flask.process_response` (`src/flask/app.py:1441-1469`) runs
`after_this_request` callbacks, then blueprint and app `after_request`
callbacks in reverse registration order (`src/flask/app.py:1458-1464`). It
then saves the session unless it is a null session
(`src/flask/app.py:1466-1467`), which reaches
`SecureCookieSessionInterface.save_session`
(`src/flask/sessions.py:337-385`).

### 1.7 Teardown

After `response(environ, start_response)` returns, `wsgi_app` calls
`ctx.pop(error)` in its `finally` block (`src/flask/app.py:1665-1677`).
`AppContext.pop` (`src/flask/ctx.py:446-504`) runs, in order:

1. `do_teardown_request` (`src/flask/ctx.py:488-490`), implemented at
   `src/flask/app.py:1471-1507`: blueprint and app `teardown_request`
   callbacks, then `request_tearing_down`.
2. `request.close()` (`src/flask/ctx.py:492-493`).
3. `do_teardown_appcontext` (`src/flask/ctx.py:495-496`), implemented at
   `src/flask/app.py:1509-1540`: `teardown_appcontext` callbacks, then
   `appcontext_tearing_down`.
4. Resets the context variable and emits `appcontext_popped`
   (`src/flask/ctx.py:498-502`).

Teardown callbacks are all allowed to run even if earlier ones fail; errors
are collected by `_CollectErrors` (`src/flask/helpers.py:654-679`) and
re-raised as a `BaseExceptionGroup`.

## 2. Every place configuration is loaded

Configuration has one in-memory destination, `app.config`, a `Config` dict
(`src/flask/config.py:50-100`). The sources that populate it, and the
environment variables that influence it, are below.

### 2.1 Construction-time defaults

- `Flask.default_config` (`src/flask/app.py:205-235`) is the built-in default
  mapping.
- `App.__init__` (`src/flask/sansio/app.py:280-341`) resolves the instance
  path (`src/flask/sansio/app.py:301-312`) and assigns
  `self.config = self.make_config(instance_relative_config)`
  (`src/flask/sansio/app.py:314-317`).
- `App.make_config` (`src/flask/sansio/app.py:480-494`) chooses the config
  root path (`root_path`, or `instance_path` when `instance_relative_config`
  is true), copies `default_config`, sets `DEBUG` from the environment via
  `get_debug_flag()`, and constructs `config_class`
  (`src/flask/sansio/app.py:489-494`).
- `ConfigAttribute` descriptors (`src/flask/config.py:20-47`) expose config
  keys as attributes. The framework defines `testing`, `secret_key`, and
  `permanent_session_lifetime` this way
  (`src/flask/sansio/app.py:206`, `src/flask/sansio/app.py:214`,
  `src/flask/sansio/app.py:223-226`).

### 2.2 Explicit `Config` loaders

These are the only framework methods that bulk-load values into
`app.config`; application code calls them in whatever order it needs.

| Loader | Location | Source and behavior |
| --- | --- | --- |
| `from_envvar` | `src/flask/config.py:102-124` | Reads an environment variable containing a file path, then delegates to `from_pyfile`. |
| `from_prefixed_env` | `src/flask/config.py:126-185` | Reads all `FLASK_*` variables (prefix configurable), parses values with `json.loads` when possible, and supports nested keys via `__`. |
| `from_pyfile` | `src/flask/config.py:187-216` | Executes a Python file and copies its uppercase attributes via `from_object`. |
| `from_object` | `src/flask/config.py:218-254` | Imports a dotted path if given a string, then copies uppercase attributes from the object/class. |
| `from_file` | `src/flask/config.py:256-302` | Opens a data file (text or binary) and passes it to a caller-supplied loader such as `json.load` or `tomllib.load`, then delegates to `from_mapping`. |
| `from_mapping` | `src/flask/config.py:304-321` | Copies uppercase keys from a mapping and/or keyword arguments. |

`get_namespace` (`src/flask/config.py:323-364`) is a read helper, not a
loader. Direct assignment (`app.config[key] = value`) and `ConfigAttribute`
setters (`src/flask/config.py:46-47`) are the remaining ways values change.

The bundled examples use these same entry points:
`examples/tutorial/flaskr/__init__.py:8-21` (`from_mapping`, `from_pyfile`,
and `update`) and `examples/celery/src/task_app/__init__.py:9-16`
(`from_mapping` and `from_prefixed_env`).

### 2.3 Environment variables and dotenv

Two helpers define the environment semantics:

- `get_debug_flag` (`src/flask/helpers.py:28-33`) reads `FLASK_DEBUG`; a
  non-empty value is true unless it is `0`, `false`, or `no`
  (case-insensitive).
- `get_load_dotenv` (`src/flask/helpers.py:36-48`) reads
  `FLASK_SKIP_DOTENV` to decide whether default dotenv files are loaded.

Dotenv loading itself is `flask.cli.load_dotenv`
(`src/flask/cli.py:698-763`). It loads `.flaskenv`, then `.env`, then an
explicit path, with later files overriding earlier ones, but never overrides
a variable already present in `os.environ`
(`src/flask/cli.py:745-761`). It is a no-op without `python-dotenv`.

The CLI wires this in at several points:

- `-e/--env-file` is an eager option (`src/flask/cli.py:517-528`) whose
  callback calls `load_dotenv` before other options
  (`src/flask/cli.py:493-512`).
- `FlaskGroup` sets Click's `auto_envvar_prefix` to `FLASK`
  (`src/flask/cli.py:582-587`), so Click options can be supplied by
  environment variables such as `FLASK_APP` and `FLASK_RUN_HOST`.
- `-A/--app` (`src/flask/cli.py:453-465`) stores the app import path via
  `_set_app` (`src/flask/cli.py:440-446`).
- `--debug/--no-debug` writes `FLASK_DEBUG` into `os.environ` so app
  factories can see it early (`src/flask/cli.py:468-482`).
- `FlaskGroup.make_context` sets `FLASK_RUN_FROM_CLI=true`
  (`src/flask/cli.py:657-676`) and creates the `ScriptInfo`.
- `ScriptInfo.load_app` discovers the app (`src/flask/cli.py:333-372`),
  including the `wsgi.py` / `app.py` fallback search
  (`src/flask/cli.py:344-356`), then, unless `set_debug_flag=False`, sets
  `app.debug = get_debug_flag()` (`src/flask/cli.py:366-369`). This happens
  after the app factory returns, so it can override a `DEBUG` value set in
  config.
- The `run` command reads `get_debug_flag()` to choose reloader/debugger
  defaults (`src/flask/cli.py:972-992`).
- The `shell` command also executes `PYTHONSTARTUP` if set
  (`src/flask/cli.py:1019-1022`).

`Flask.run` has its own environment interactions
(`src/flask/app.py:641-764`): it ignores the call when
`FLASK_RUN_FROM_CLI=true` (`src/flask/app.py:704-716`), loads dotenv files
when `get_load_dotenv(load_dotenv)` allows it
(`src/flask/app.py:718-719`), applies `FLASK_DEBUG` if present
(`src/flask/app.py:721-723`), lets the explicit `debug` argument win
(`src/flask/app.py:725-727`), and derives host/port from `SERVER_NAME` when
available (`src/flask/app.py:729-748`).

### 2.4 Where loaded configuration is consumed

For completeness, the framework reads `app.config` at these runtime sites:

- URL/host binding: `TRUSTED_HOSTS`, `SERVER_NAME`, `APPLICATION_ROOT`,
  `PREFERRED_URL_SCHEME` (`src/flask/app.py:528-561`).
- Debug and template reload: `DEBUG`, `TEMPLATES_AUTO_RELOAD`
  (`src/flask/sansio/app.py:550-568`, `src/flask/app.py:485-490`).
- Error behavior: `TRAP_BAD_REQUEST_ERRORS`, `TRAP_HTTP_EXCEPTIONS`,
  `PROPAGATE_EXCEPTIONS` (`src/flask/app.py:901-904`,
  `src/flask/app.py:950-953`, `src/flask/sansio/app.py:911-927`).
- Automatic options: `PROVIDE_AUTOMATIC_OPTIONS`
  (`src/flask/sansio/app.py:634-643`).
- Static/file responses: `SEND_FILE_MAX_AGE_DEFAULT`, `USE_X_SENDFILE`
  (`src/flask/app.py:380-388`, `src/flask/blueprints.py:72`,
  `src/flask/helpers.py:402-414`).
- Request/response limits: `MAX_CONTENT_LENGTH`, `MAX_FORM_MEMORY_SIZE`,
  `MAX_FORM_PARTS`, `MAX_COOKIE_SIZE` (`src/flask/wrappers.py:59-86`,
  `src/flask/wrappers.py:92-113`, `src/flask/wrappers.py:119-140`,
  `src/flask/wrappers.py:244-255`).
- Sessions: cookie name/domain/path/flags, refresh behavior, and signing
  key fallbacks (`src/flask/sessions.py:171-247`,
  `src/flask/sessions.py:303-321`).
- Template debugging: `EXPLAIN_TEMPLATE_LOADING`
  (`src/flask/templating.py:60`).
- Test client URL defaults: `SERVER_NAME`, `APPLICATION_ROOT`,
  `PREFERRED_URL_SCHEME` (`src/flask/testing.py:66-73`).

## 3. The three riskiest pieces of code

### 3.1 Configuration files are executed as Python, and the environment can choose the file

`Config.from_pyfile` compiles and `exec`s the file in the application
process (`src/flask/config.py:207-210`) before copying its uppercase names
(`src/flask/config.py:215`). `Config.from_envvar` takes the path directly
from an environment variable and delegates to it
(`src/flask/config.py:114-124`). `from_object` with a string similarly
imports an arbitrary dotted path (`src/flask/config.py:250-254`).

This is intentional, but it means configuration is a code-execution trust
boundary, not a data format. Anyone who can write the config file, or control
both the environment variable and a loadable file it points to, can execute
code with the application's privileges. `silent=True` only suppresses
missing-file errors (`src/flask/config.py:210-213`); it does not make
execution safer.

### 3.2 The deprecated-signature compatibility shim mutates the base `Flask` class

`Flask.__init_subclass__` (`src/flask/app.py:251-306`) inspects every
overridden dispatch method and tries to detect the old signature using
`inspect.signature` heuristics (`src/flask/app.py:279-297`). When it finds
one, it wraps the subclass method with `remove_ctx`
(`src/flask/app.py:305`) **and** replaces the method on the base `Flask`
class with `add_ctx(base_method)` (`src/flask/app.py:306`).

The base-class mutation is process-wide and order-dependent: importing a
third-party subclass can change dispatch behavior for unrelated code, and
multiple old-style subclasses can stack wrappers on `Flask` itself. The
`remove_ctx`/`add_ctx` helpers (`src/flask/app.py:82-105`) make the shim
work, but the global mutation and signature guessing make this the most
fragile part of the request path to debug.

### 3.3 External URLs trust the `Host` header unless `TRUSTED_HOSTS` is configured

`TRUSTED_HOSTS` defaults to `None` (`src/flask/app.py:213`). In
`create_url_adapter`, the request's `trusted_hosts` is only set from config,
and the explicit `request.host` access that would trigger validation is a
no-op allowlist-wise when the value is `None`
(`src/flask/app.py:527-532`). The adapter is then bound to the request
(`src/flask/app.py:546-549`).

Consequently, `url_for(..., _external=True)` (or `_scheme=...`) builds an
absolute URL from the request's host (`src/flask/app.py:1202-1217`,
`src/flask/app.py:1245-1254`). Without `TRUSTED_HOSTS` or equivalent
validation at the proxy, a poisoned `Host` header can propagate into
absolute links such as password-reset or email URLs. This is the one risk
on this list that is primarily a deployment/configuration responsibility,
but the code path is here.
