# Architecture

This repository is Flask 3.2.0.dev (`pyproject.toml:1-4`). Flask is a WSGI
framework: the `Flask` class in `src/flask/app.py:108` extends the sans-IO
`App` in `src/flask/sansio/app.py:60`, which in turn extends `Scaffold` in
`src/flask/sansio/scaffold.py`. The sans-IO layer holds routing, configuration,
blueprint, and template registration; the concrete layer adds WSGI request
handling, contexts, sessions, and the CLI.

## 1. Request flow: entry point to response

### Entry points

- **WSGI server:** the server calls `Flask.__call__`
  (`src/flask/app.py:1679-1686`), which delegates to `Flask.wsgi_app`
  (`src/flask/app.py:1627-1677`). Middleware is meant to wrap `app.wsgi_app`,
  not the app object (`src/flask/app.py:1630-1641`).
- **Development server:** `Flask.run` (`src/flask/app.py:641-764`) or the
  `flask run` command (`src/flask/cli.py:881-995`) calls Werkzeug's
  `run_simple`.
- **CLI:** the console script is `flask = "flask.cli:main"`
  (`pyproject.toml:81-83`), which invokes the `FlaskGroup` defined at
  `src/flask/cli.py:1109-1126`.

### Lifecycle

```text
WSGI server
  -> Flask.__call__ (app.py:1679-1686)
  -> Flask.wsgi_app (app.py:1627-1677)
     -> request_context / AppContext.from_environ (app.py:1562-1576, ctx.py:339-348)
     -> ctx.push: contextvar, appcontext_pushed, open session, URL match
        (ctx.py:416-444)
     -> full_dispatch_request (app.py:1023-1054)
        -> request_started signal
        -> preprocess_request: URL value preprocessors, before_request
           (app.py:1409-1439)
        -> dispatch_request: routing exception / automatic OPTIONS / view
           (app.py:993-1021)
        -> handle_user_exception on error (app.py:880-914)
     -> finalize_request (app.py:1056-1090)
        -> make_response (app.py:1267-1407)
        -> process_response: after_this_request, after_request, save session
           (app.py:1441-1469)
        -> request_finished signal
     -> response(environ, start_response) (app.py:1665)
     -> finally: ctx.pop(error) (app.py:1666-1677)
        -> teardown_request, request.close, teardown_appcontext,
           appcontext_popped (ctx.py:446-504)
```

1. **Context construction.** `wsgi_app` calls
   `self.request_context(environ)` at `src/flask/app.py:1653`, which calls
   `AppContext.from_environ` (`src/flask/app.py:1562-1576`,
   `src/flask/ctx.py:339-348`). That builds `app.request_class(environ)`
   (the default `Request` is defined at `src/flask/wrappers.py:18`), attaches
   `app.json` to it, and constructs an `AppContext`.
   `AppContext.__init__` (`src/flask/ctx.py:300-337`) creates `g`, stores the
   request, and calls `app.create_url_adapter(request)`
   (`src/flask/app.py:507-564`). The adapter applies `TRUSTED_HOSTS`, forces
   host validation, and binds the URL map. An `HTTPException` during binding
   is saved as `request.routing_exception` (`src/flask/ctx.py:325-329`).

2. **Context push, session, and routing.** `ctx.push()`
   (`src/flask/ctx.py:416-444`) stores the context in the `_cv_app`
   `ContextVar` (`src/flask/globals.py:40-45`), emits `appcontext_pushed`,
   opens the session through `_get_session`
   (`src/flask/ctx.py:381-393`, which calls
   `session_interface.open_session` at `src/flask/sessions.py:323-335`), and
   then calls `match_request` (`src/flask/ctx.py:405-414`). Matching uses
   `url_adapter.match(return_rule=True)` and sets `request.url_rule` and
   `request.view_args`, or sets `request.routing_exception`. The session is
   opened before matching so custom URL converters can use it
   (`src/flask/ctx.py:436-444`). The `request`, `session`, `g`, and
   `current_app` proxies resolve through `_cv_app`
   (`src/flask/globals.py:40-62`).

3. **Preprocessing and dispatch.** `full_dispatch_request`
   (`src/flask/app.py:1023-1054`) marks the app as having handled a request,
   emits `request_started`, and calls `preprocess_request`
   (`src/flask/app.py:1409-1439`). That runs URL value preprocessors, then
   `before_request` functions, app first and then blueprints from parent to
   child (`names = (None, *reversed(req.blueprints))` at line 1424). The first
   non-`None` return value short-circuits dispatch.

   If preprocessing returns `None`, `dispatch_request`
   (`src/flask/app.py:993-1021`) raises any routing exception via
   `raise_routing_exception` (`src/flask/app.py:566-592`), answers automatic
   `OPTIONS` via `make_default_options_response`
   (`src/flask/app.py:1092-1106`), and otherwise calls
   `self.ensure_sync(self.view_functions[rule.endpoint])(**view_args)`
   (`src/flask/app.py:1021`). Async views are wrapped by
   `ensure_sync`/`async_to_sync` (`src/flask/app.py:1108-1143`).

   Exceptions from preprocessing or the view are passed to
   `handle_user_exception` (`src/flask/app.py:880-914`). HTTP exceptions go
   to `handle_http_exception` (`src/flask/app.py:841-878`), which looks up a
   handler by code and MRO for the current blueprint chain; other exceptions
   use the same handler lookup, or are re-raised if no handler exists.

4. **Response construction.** `finalize_request`
   (`src/flask/app.py:1056-1090`) calls `make_response`
   (`src/flask/app.py:1267-1407`), which unpacks `(body, status, headers)`
   tuples and converts strings/bytes/iterators, dicts/lists (JSON),
   `Response` instances, and WSGI callables into `self.response_class`.
   `process_response` (`src/flask/app.py:1441-1469`) then runs
   `after_this_request` callbacks (`ctx._after_request_functions`), then
   `after_request` callbacks in reverse registration order, blueprint child
   to parent and finally the app (`chain(ctx.request.blueprints, (None,))` at
   line 1461). It saves the session unless it is a null session
   (`src/flask/app.py:1466-1467`,
   `src/flask/sessions.py:337-385`), and `request_finished` is emitted
   afterward (`src/flask/app.py:1081-1083`).

   If the view renders a template, `render_template`
   (`src/flask/templating.py:136-148`) uses the app's Jinja environment;
   `_render` (`src/flask/templating.py:123-133`) calls
   `update_template_context` (`src/flask/app.py:594-627`) and emits
   `before_render_template` / `template_rendered`.

5. **WSGI response and teardown.** Back in `wsgi_app`, the response object is
   called as a WSGI application: `return response(environ, start_response)`
   (`src/flask/app.py:1665`). The `finally` block
   (`src/flask/app.py:1666-1677`) preserves the context for the debugger if
   requested and calls `ctx.pop(error)`. `AppContext.pop`
   (`src/flask/ctx.py:446-504`) runs `do_teardown_request`
   (`src/flask/app.py:1471-1507`), closes the request, runs
   `do_teardown_appcontext` (`src/flask/app.py:1509-1540`), resets the
   context variable, emits `appcontext_popped`, and raises any collected
   teardown errors through `_CollectErrors`
   (`src/flask/helpers.py:654-679`).

6. **Unhandled exceptions.** The inner `except Exception` in `wsgi_app`
   (`src/flask/app.py:1659-1661`) calls `handle_exception`
   (`src/flask/app.py:916-971`). It emits `got_request_exception`, honors
   `PROPAGATE_EXCEPTIONS` (defaulting to `testing or debug`), logs via
   `log_exception` (`src/flask/app.py:973-990`), creates a 500
   `InternalServerError`, optionally invokes a 500 handler, and finalizes
   with `from_error_handler=True`. A bare `except:` records and re-raises
   `BaseException` (`src/flask/app.py:1662-1664`).

## 2. Every place configuration is loaded

"Loaded" here means anything that populates `app.config` or changes startup
behavior from files or the environment. `Config` is a plain `dict` subclass
(`src/flask/config.py:50`), so direct writes such as
`app.config["KEY"] = value` and `app.config.update(...)` are also always
possible.

### 2.1 Construction-time defaults

- `Flask.__init__` (`src/flask/app.py:308-361`) passes constructor options
  (static/template folders, host/subdomain matching, instance path, root
  path) to `App.__init__`.
- `App.__init__` resolves `instance_path` (explicit or
  `auto_find_instance_path`, `src/flask/sansio/app.py:301-317` and
  `src/flask/sansio/app.py:508-519`) and creates the config with
  `self.config = self.make_config(instance_relative_config)`
  (`src/flask/sansio/app.py:317`).
- `App.make_config` (`src/flask/sansio/app.py:480-494`) chooses the config
  root (`instance_path` when `instance_relative_config=True`, otherwise
  `root_path`), copies `Flask.default_config`
  (`src/flask/app.py:205-235`), replaces `DEBUG` with `get_debug_flag()`
  (`src/flask/helpers.py:28-33`), and instantiates `config_class`.
  `Config.__init__` stores the defaults and `root_path`
  (`src/flask/config.py:94-100`).
- `ConfigAttribute` (`src/flask/config.py:20-47`) exposes config keys as
  attributes: `testing`, `secret_key`, and `permanent_session_lifetime` are
  defined at `src/flask/sansio/app.py:206-226`; `debug` is a property that
  reads/writes `config["DEBUG"]` and updates Jinja auto-reload
  (`src/flask/sansio/app.py:550-568`).

### 2.2 Explicit `Config` loaders

These are called by application code, normally in an application factory;
Flask does not call them automatically.

| Method | Location | Behavior |
| --- | --- | --- |
| `from_envvar` | `src/flask/config.py:102-124` | Reads a file path from an environment variable, then delegates to `from_pyfile`. |
| `from_prefixed_env` | `src/flask/config.py:126-185` | Loads `FLASK_*` variables (prefix is configurable), JSON-parses values, and supports nested dicts with `__`. |
| `from_pyfile` | `src/flask/config.py:187-216` | Executes a Python file with `exec(compile(...))` (`src/flask/config.py:208-209`), then calls `from_object`. |
| `from_object` | `src/flask/config.py:218-254` | Imports a dotted path if given a string, then copies uppercase attributes. |
| `from_file` | `src/flask/config.py:256-302` | Opens a file in text or binary mode, passes it to a caller-supplied loader (JSON, TOML, etc.), then calls `from_mapping`. |
| `from_mapping` | `src/flask/config.py:304-321` | Copies uppercase keys from a mapping and/or keyword arguments. |
| `get_namespace` | `src/flask/config.py:323-364` | Read-only helper returning a filtered subset of existing config. |

`from_pyfile` and `from_file` resolve relative paths against
`Config.root_path` (`src/flask/config.py:204` and
`src/flask/config.py:290`). Only uppercase keys are copied by `from_object`
and `from_mapping` (and therefore by `from_pyfile`, which delegates to
`from_object`); `from_prefixed_env` keeps the key exactly as it appears after
the prefix.

Examples in this repository use these layers: the tutorial applies defaults
with `from_mapping`, then instance config with `from_pyfile(..., silent=True)`,
then test overrides with `update` (`examples/tutorial/flaskr/__init__.py:8-21`);
the Celery example uses `from_mapping` followed by `from_prefixed_env`
(`examples/celery/src/task_app/__init__.py:9-16`).

### 2.3 Environment variables, dotenv files, and CLI

- `get_debug_flag` reads `FLASK_DEBUG` (`src/flask/helpers.py:28-33`). It is
  used when constructing config (`src/flask/sansio/app.py:493`), after CLI
  app discovery (`src/flask/cli.py:366-369`), by `flask run`
  (`src/flask/cli.py:972`), and by `Flask.run` after dotenv loading
  (`src/flask/app.py:721-723`).
- `get_load_dotenv` reads `FLASK_SKIP_DOTENV`
  (`src/flask/helpers.py:36-48`). It controls `ScriptInfo`
  (`src/flask/cli.py:322`) and `Flask.run` (`src/flask/app.py:718`).
- `load_dotenv` (`src/flask/cli.py:698-763`) merges `.flaskenv`, then `.env`,
  then an explicit path, with later files winning; variables already present
  in `os.environ` are never overwritten (`src/flask/cli.py:745-761`). It is
  called by the eager `-e/--env-file` option callback
  (`src/flask/cli.py:493-528`) and by `Flask.run`
  (`src/flask/app.py:718-719`). `FlaskGroup.parse_args` handles the env-file
  and app options early for help/no-arg invocation
  (`src/flask/cli.py:678-688`).
- `FlaskGroup` sets Click's `auto_envvar_prefix="FLASK"`
  (`src/flask/cli.py:585`), so CLI options can also come from `FLASK_*`
  environment variables. The eager `--app` option is defined at
  `src/flask/cli.py:453-465`; `ScriptInfo.load_app`
  (`src/flask/cli.py:333-372`) resolves `--app` / `FLASK_APP`, falls back to
  `wsgi.py` then `app.py`, supports factories, and sets `app.debug`.
- `--debug/--no-debug` writes `FLASK_DEBUG` into the environment so factories
  can read it (`src/flask/cli.py:468-490`). `FlaskGroup.make_context` sets
  `FLASK_RUN_FROM_CLI=true` (`src/flask/cli.py:657-676`), which makes
  `Flask.run` a no-op (`src/flask/app.py:706-716`).
- `Flask.run` (`src/flask/app.py:641-764`) loads dotenv files, applies
  `FLASK_DEBUG`, lets an explicit `debug` argument win
  (`src/flask/app.py:725-727`), derives host/port from the `SERVER_NAME`
  config when present (`src/flask/app.py:729-748`), defaults
  `use_reloader` and `use_debugger` from `self.debug` and `threaded` to
  `True` (`src/flask/app.py:750-752`), and calls `run_simple`.
- `flask run` (`src/flask/cli.py:881-995`) has Click defaults for host/port,
  reads debug via `get_debug_flag` (`src/flask/cli.py:972`), defaults
  reload/debugger from debug (`src/flask/cli.py:974-978`), and calls
  `run_simple` (`src/flask/cli.py:982-992`). The `--debug` option is inserted
  into the command at `src/flask/cli.py:995`.
- `flask shell` reads `PYTHONSTARTUP` (`src/flask/cli.py:1019-1022`).

### 2.4 Runtime reads of loaded configuration

These are not additional load mechanisms, but they are every place the
framework consults `app.config` at runtime:

| Location | Keys / purpose |
| --- | --- |
| `src/flask/app.py:380` | `SEND_FILE_MAX_AGE_DEFAULT` for `send_file`. |
| `src/flask/app.py:485` | `TEMPLATES_AUTO_RELOAD` for the Jinja environment. |
| `src/flask/app.py:493-503` | Exposes `config` (and request/session/g proxies) as Jinja globals. |
| `src/flask/app.py:528-561` | `TRUSTED_HOSTS`, `SERVER_NAME`, `APPLICATION_ROOT`, `PREFERRED_URL_SCHEME` for URL binding/generation. |
| `src/flask/app.py:729` | `SERVER_NAME` for development-server host/port. |
| `src/flask/app.py:902` | `TRAP_BAD_REQUEST_ERRORS` while handling user exceptions. |
| `src/flask/app.py:950` | `PROPAGATE_EXCEPTIONS` in `handle_exception`. |
| `src/flask/sansio/app.py:561-567` | `DEBUG` and `TEMPLATES_AUTO_RELOAD` via the `debug` property. |
| `src/flask/sansio/app.py:642` | `PROVIDE_AUTOMATIC_OPTIONS` when adding URL rules. |
| `src/flask/sansio/app.py:911-914` | `TRAP_HTTP_EXCEPTIONS`, `TRAP_BAD_REQUEST_ERRORS` in `trap_http_exception`. |
| `src/flask/blueprints.py:72` | `SEND_FILE_MAX_AGE_DEFAULT` for blueprint static files. |
| `src/flask/helpers.py:402-414` | `USE_X_SENDFILE` (plus app response class/root path) for `send_file`. |
| `src/flask/sessions.py:171-247` | Session cookie name/domain/path/httponly/secure/samesite/partitioned, `APPLICATION_ROOT`, `SESSION_REFRESH_EACH_REQUEST`, and `PERMANENT_SESSION_LIFETIME`. |
| `src/flask/sessions.py:303-330` | `SECRET_KEY` (via `app.secret_key`), `SECRET_KEY_FALLBACKS`, and `PERMANENT_SESSION_LIFETIME` for signing and expiry. |
| `src/flask/templating.py:60` | `EXPLAIN_TEMPLATE_LOADING` in the dispatching Jinja loader. |
| `src/flask/testing.py:66-73` | `SERVER_NAME`, `APPLICATION_ROOT`, `PREFERRED_URL_SCHEME` in `EnvironBuilder`. |
| `src/flask/wrappers.py:86` | `MAX_CONTENT_LENGTH` per request. |
| `src/flask/wrappers.py:113` | `MAX_FORM_MEMORY_SIZE` per request. |
| `src/flask/wrappers.py:140` | `MAX_FORM_PARTS` per request. |
| `src/flask/wrappers.py:252` | `MAX_COOKIE_SIZE` on responses. |
| `src/flask/json/provider.py:208` | `app.debug` (i.e. `DEBUG`) controls pretty JSON output. |

Repository tooling configuration is separate from runtime config:
`pyproject.toml` holds pytest (`pyproject.toml:106-110`), coverage
(`pyproject.toml:112-124`), mypy (`pyproject.toml:126-140`), ruff
(`pyproject.toml:142-160`), and tox (`pyproject.toml:165-272`) settings;
`.pre-commit-config.yaml`, `.readthedocs.yaml`, and `docs/conf.py` configure
linting, docs hosting, and Sphinx respectively.

## 3. The three riskiest pieces of code

### 1. `Flask.__init_subclass__` mutates the base class to support old overrides

**Where:** `src/flask/app.py:251-306`, with helpers `remove_ctx`
(`src/flask/app.py:82-91`) and `add_ctx` (`src/flask/app.py:94-105`).

For each subclass that overrides a dispatch method with the old signature,
Flask wraps the subclass method with `remove_ctx`
(`src/flask/app.py:305`) **and replaces the method on the `Flask` base class
itself** with `add_ctx(base_method)` (`src/flask/app.py:306`). That mutation
is process-wide: it affects every app instance and every other subclass, not
just the subclass being defined. Each additional old-style subclass wraps the
already-patched base method again, so the wrapper stack (and how calls are
routed) depends on class-definition order.

The compatibility check only looks at the second parameter's name or
annotation (`src/flask/app.py:278-297`), so unusual signatures can be
misclassified. `add_ctx` also silently injects the current app context when
called without arguments (`src/flask/app.py:98-101`), turning what would be a
`TypeError` into a context-dependent call that can fail with `RuntimeError`
outside a context. Because this wraps the central dispatch/teardown methods,
a mistake here changes request handling globally and is difficult to debug.

### 2. Context teardown can replace the real response or exception

**Where:** `AppContext.pop` (`src/flask/ctx.py:446-504`), called from
`wsgi_app`'s `finally` (`src/flask/app.py:1666-1677`); error aggregation in
`_CollectErrors` (`src/flask/helpers.py:654-679`); per-request and
per-app teardown aggregation at `src/flask/app.py:1496-1507` and
`src/flask/app.py:1531-1540`.

`_CollectErrors.__exit__` returns `True` for every exception, including
`KeyboardInterrupt` and `SystemExit` (`src/flask/helpers.py:665-674`), and
`raise_any` raises a `BaseExceptionGroup`
(`src/flask/helpers.py:676-679`). Teardown errors are grouped once in
`do_teardown_request` / `do_teardown_appcontext`, then grouped again in
`AppContext.pop` (`src/flask/ctx.py:486-504`). Because `ctx.pop(error)` runs
in `finally`, a teardown failure is raised after the response has been
produced and can supersede that response or the original exception; callers
may see a nested exception group instead of the root cause.

There is also a gap before the `try`: `ctx = self.request_context(environ)`
is at `src/flask/app.py:1653`, outside the handler at
`src/flask/app.py:1655-1664`. An exception while constructing the request or
context therefore bypasses `handle_exception`, logging, and teardown
entirely.

### 3. The default session implementation is a security- and availability-sensitive trust boundary

**Where:** `SecureCookieSessionInterface` (`src/flask/sessions.py:284-385`),
especially `get_signing_serializer` (`src/flask/sessions.py:303-321`),
`open_session` (`src/flask/sessions.py:323-335`), and `save_session`
(`src/flask/sessions.py:337-385`). It is the default
`session_interface` (`src/flask/app.py:249`), and `AppContext.push` opens the
session on every request (`src/flask/ctx.py:436-439`), so this code is on the
hot path even for views that never touch `session`.

Three concrete hazards:

- `get_signing_serializer` returns `None` when no secret key is set
  (`src/flask/sessions.py:303-305`). `open_session` handles that, but
  `save_session` calls `self.get_signing_serializer(app).dumps(...)`
  unconditionally (`src/flask/sessions.py:373`). If the key is cleared after
  the session was opened and the session is non-empty and due to be written,
  saving raises `AttributeError` instead of failing cleanly.
- `open_session` catches only `BadSignature`
  (`src/flask/sessions.py:334-335`). itsdangerous also raises `BadPayload`
  for a correctly signed but undecodable payload, and `BadPayload` is not a
  `BadSignature` subclass, so such a cookie propagates as a 500 rather than
  producing an empty session.
- The cookie is signed, not encrypted (`src/flask/sessions.py:284-287`):
  session contents are readable by the client, so secrets must not be stored
  there. The default digest is SHA-1 via `_lazy_sha1`
  (`src/flask/sessions.py:276-293`), a legacy choice retained for
  compatibility and FIPS-safe lazy loading.
