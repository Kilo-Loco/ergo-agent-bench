# Architecture

This repository is Flask 3.2.0.dev. Flask is a WSGI framework: the application
object is a callable, and a WSGI server (or the Werkzeug development server)
invokes it with an `environ` dict and a `start_response` callable.

The code is split into three layers:

- `src/flask/app.py` — the concrete WSGI application (`Flask`), request
  dispatch, response construction, and error handling.
- `src/flask/sansio/` — I/O-independent base classes: `App` in
  `src/flask/sansio/app.py:60` and `Scaffold` in
  `src/flask/sansio/scaffold.py`. These hold configuration, routing,
  blueprint, and callback registries. "sans-I/O" means they do not import or
  depend on a WSGI server.
- `src/flask/ctx.py`, `src/flask/globals.py`, `src/flask/wrappers.py`,
  `src/flask/sessions.py`, `src/flask/templating.py` — request/application
  context, context-local proxies, request/response classes, sessions, and
  templates.

The active application context is stored in a `ContextVar` named
`flask.app_ctx` at `src/flask/globals.py:40`. `current_app`, `g`, `request`,
and `session` are `LocalProxy` objects bound to that variable at
`src/flask/globals.py:41-49` and `src/flask/globals.py:57-62`.

## Request flow: entry point to response

### 0. Getting to the Flask callable

A production WSGI server is configured with the `Flask` instance directly.
For development there are two equivalent entry paths:

- Console script: `pyproject.toml:81-82` maps `flask` to `flask.cli:main`,
  which calls `cli.main()` at `src/flask/cli.py:1121-1122`. The Click group is
  defined at `src/flask/cli.py:1109-1118`.
- `python -m flask`: `src/flask/__main__.py:1-3` imports and calls the same
  `main`.

`flask run` loads the app through `ScriptInfo.load_app()` at
`src/flask/cli.py:333-372`, then starts Werkzeug's `run_simple` in
`run_command` at `src/flask/cli.py:934-992` (server call at
`src/flask/cli.py:982-992`). `Flask.run()` is the programmatic equivalent and
calls `run_simple` at `src/flask/app.py:756-759`.

The server calls the application object. `Flask.__call__` is only a thin
wrapper and delegates to `wsgi_app` at `src/flask/app.py:1679-1686`.

### 1. Build the request context and URL adapter

`Flask.wsgi_app` starts at `src/flask/app.py:1627`.

1. `ctx = self.request_context(environ)` at `src/flask/app.py:1653`.
   `request_context` returns `AppContext.from_environ(self, environ)` at
   `src/flask/app.py:1562-1576`.
2. `AppContext.from_environ` creates the request object with
   `app.request_class(environ)`, attaches `app.json` as `json_module`, and
   constructs the `AppContext` at `src/flask/ctx.py:339-348`.
3. `AppContext.__init__` calls `app.create_url_adapter(request)` at
   `src/flask/ctx.py:325-329`. `create_url_adapter` is at
   `src/flask/app.py:507-564`: it applies `TRUSTED_HOSTS` and forces host
   validation at `src/flask/app.py:528-532`, reads `SERVER_NAME` at
   `src/flask/app.py:534`, and binds the Werkzeug URL map to the request at
   `src/flask/app.py:546-554`. Outside a request it binds using `SERVER_NAME`,
   `APPLICATION_ROOT`, and `PREFERRED_URL_SCHEME` at
   `src/flask/app.py:556-562`.
   An `HTTPException` during adapter creation (for example an invalid trusted
   host) is stored on `request.routing_exception` rather than raised
   immediately (`src/flask/ctx.py:327-329`).

At this point a context exists, but it is not yet active.

### 2. Push the context, open the session, and match the URL

`ctx.push()` is called at `src/flask/app.py:1657`; the implementation is
`src/flask/ctx.py:416-444`.

1. `_push_count` is incremented at `src/flask/ctx.py:428`. A nested push of
   the same context only increments the counter and returns at
   `src/flask/ctx.py:430-431`.
2. The context is stored in `_cv_app` at `src/flask/ctx.py:433`, making
   `current_app`, `g`, `request`, and `session` resolve. The
   `appcontext_pushed` signal is sent at `src/flask/ctx.py:434`.
3. For a request context, the session is opened before URL matching at
   `src/flask/ctx.py:436-439`, via `_get_session` at
   `src/flask/ctx.py:381-393`. `_get_session` calls
   `session_interface.open_session` at `src/flask/ctx.py:387-388` and falls
   back to a null session at `src/flask/ctx.py:390-391`. The default
   `SecureCookieSessionInterface.open_session` reads and verifies the signed
   cookie at `src/flask/sessions.py:323-335`.
4. The URL is matched at `src/flask/ctx.py:441-444` by `match_request`
   (`src/flask/ctx.py:405-414`). The matched `url_rule` and `view_args` are
   stored on the request at `src/flask/ctx.py:414`; a routing failure is
   stored as `request.routing_exception` at `src/flask/ctx.py:410-412`.

Opening the session before matching is deliberate: custom session interfaces
can use the request context, and custom URL converters can use the session
(`src/flask/ctx.py:437-442`).

### 3. Full dispatch: signals, preprocessors, before-request, view

`full_dispatch_request(ctx)` is called at `src/flask/app.py:1658`; its body is
`src/flask/app.py:1023-1054`.

1. The first-request flag is set at `src/flask/app.py:1045`. This is what
   makes later calls to setup methods such as `route` and
   `register_blueprint` fail via `_check_setup_finished` at
   `src/flask/sansio/app.py:411-421`.
2. `request_started` is sent at `src/flask/app.py:1047-1048`.
3. `preprocess_request(ctx)` runs at `src/flask/app.py:1049`. Its body at
   `src/flask/app.py:1423-1439` calls, in order:
   - URL value preprocessors for the app and then the active blueprint chain
     (`src/flask/app.py:1426-1429`);
   - `before_request` functions in the same order
     (`src/flask/app.py:1431-1437`). A non-`None` return short-circuits the
     view and becomes the response value.

   The blueprint names come from `request.blueprints`, which is derived from
   the matched endpoint at `src/flask/wrappers.py:161-195` and split into
   parent names by `_split_blueprint_path` at
   `src/flask/helpers.py:645-651`. `reversed(...)` gives app-before-blueprint
   order for preprocessing.
4. If preprocessing returned `None`, `dispatch_request(ctx)` runs at
   `src/flask/app.py:1050-1051`. Its body at `src/flask/app.py:993-1021`:
   - raises the stored routing exception at `src/flask/app.py:1009-1010`;
   - returns an automatic `OPTIONS` response when appropriate at
     `src/flask/app.py:1011-1018`;
   - otherwise looks up `view_functions[rule.endpoint]` and calls it with
     `view_args` at `src/flask/app.py:1020-1021`.

   `ensure_sync` wraps coroutine view functions at
   `src/flask/app.py:1108-1120`, using asgiref's `async_to_sync` at
   `src/flask/app.py:1122-1143`.
5. Exceptions from preprocessing or the view are caught at
   `src/flask/app.py:1052-1053` and passed to `handle_user_exception`.

### 4. Exception handling

There are two distinct exception paths.

**Exceptions inside dispatch.** `handle_user_exception(ctx, e)` at
`src/flask/app.py:880-914`:

- marks `BadRequestKeyError` for detailed display when debug/trapping is on
  (`src/flask/app.py:901-904`);
- sends `HTTPException` to `handle_http_exception` unless it is trapped
  (`src/flask/app.py:906-907`);
- otherwise looks up a registered error handler and calls it, or re-raises if
  none exists (`src/flask/app.py:909-914`).

`handle_http_exception` at `src/flask/app.py:841-878` ignores proxy exceptions
without a code, lets routing exceptions become responses, and otherwise
finds/calls an error handler. Handler lookup is implemented by
`_find_error_handler` at `src/flask/sansio/app.py:869-892`: it searches by
HTTP code then exception class, following the exception MRO, with blueprint
handlers before app handlers.

**Exceptions that escape dispatch/finalization.** `wsgi_app` catches them at
`src/flask/app.py:1659-1664` and calls `handle_exception(ctx, e)` at
`src/flask/app.py:916-971`:

- sends `got_request_exception` at `src/flask/app.py:949`;
- re-raises when `PROPAGATE_EXCEPTIONS` is true (defaulting to
  `testing or debug`) at `src/flask/app.py:950-961`;
- otherwise logs the exception and builds an `InternalServerError`, optionally
  using a 500 handler, then finalizes that response at
  `src/flask/app.py:963-971`.

### 5. Finalize the response

`finalize_request(ctx, rv)` is called at `src/flask/app.py:1054`; its body is
`src/flask/app.py:1056-1090`.

1. `make_response(rv)` at `src/flask/app.py:1078` converts the view's return
   value. `make_response` at `src/flask/app.py:1267-1407` handles:
   - tuples `(body, status, headers)` / `(body, status)` / `(body, headers)`
     at `src/flask/app.py:1327-1346`;
   - `None` as an error at `src/flask/app.py:1348-1354`;
   - strings/bytes/iterators, dicts/lists (JSON), response instances, and WSGI
     callables at `src/flask/app.py:1356-1393`;
   - final status and header application at `src/flask/app.py:1395-1407`.
2. `process_response(ctx, response)` runs at `src/flask/app.py:1080`. Its
   body at `src/flask/app.py:1441-1469` calls, in order:
   - `after_this_request` callbacks stored on the context at
     `src/flask/app.py:1458-1459`;
   - `after_request` callbacks for the blueprint chain and app, each in
     reverse registration order, at `src/flask/app.py:1461-1464`;
   - session saving at `src/flask/app.py:1466-1467`. The default
     `save_session` sets/deletes the signed cookie at
     `src/flask/sessions.py:337-385`.
3. `request_finished` is sent at `src/flask/app.py:1081-1083`.
4. If `process_response` or the signal raises, the error is re-raised for the
   normal path; when this finalization is already handling an error, it is
   logged instead (`src/flask/app.py:1084-1089`). `finalize_request` is called
   outside the `try` in `full_dispatch_request`, so a normal-path
   finalization error propagates to `wsgi_app`'s `handle_exception`.

### 6. WSGI response and teardown

Back in `wsgi_app`, the response object is invoked as a WSGI application:
`return response(environ, start_response)` at `src/flask/app.py:1665`.

The `finally` block at `src/flask/app.py:1666-1677` then:

- offers the context to Werkzeug's debugger preservation hook
  (`src/flask/app.py:1667-1668`);
- applies the deprecated `should_ignore_error` hook
  (`src/flask/app.py:1670-1675`);
- calls `ctx.pop(error)` at `src/flask/app.py:1677`.

`AppContext.pop` at `src/flask/ctx.py:446-504`:

1. validates that this is the active context at
   `src/flask/ctx.py:465-479`, decrements `_push_count`, and returns early if
   the context is still nested at `src/flask/ctx.py:481-484`;
2. runs `teardown_request` callbacks and the `request_tearing_down` signal at
   `src/flask/ctx.py:488-490`, implemented by `do_teardown_request` at
   `src/flask/app.py:1471-1507`;
3. closes the request at `src/flask/ctx.py:492-493`;
4. runs `teardown_appcontext` callbacks and the `appcontext_tearing_down`
   signal at `src/flask/ctx.py:495-496`, implemented by
   `do_teardown_appcontext` at `src/flask/app.py:1509-1540`;
5. resets the `ContextVar` at `src/flask/ctx.py:498-499`, sends
   `appcontext_popped` at `src/flask/ctx.py:501-502`, and raises any collected
   teardown errors at `src/flask/ctx.py:504`.

Teardown callbacks are all called even if earlier ones fail: the
`_CollectErrors` helper collects exceptions and `raise_any` raises a
`BaseExceptionGroup` at `src/flask/helpers.py:654-679`.

### Flow summary

```text
WSGI server
  -> Flask.__call__                              src/flask/app.py:1679
  -> Flask.wsgi_app                              src/flask/app.py:1627
     -> AppContext.from_environ                  src/flask/ctx.py:339
        -> request_class(environ)                src/flask/ctx.py:346
        -> create_url_adapter                    src/flask/app.py:507
                                                 src/flask/ctx.py:325
     -> AppContext.push                          src/flask/ctx.py:416
        -> set _cv_app, appcontext_pushed        src/flask/ctx.py:433-434
        -> open_session                          src/flask/ctx.py:436-439
        -> match_request                         src/flask/ctx.py:441-444
     -> Flask.full_dispatch_request              src/flask/app.py:1023
        -> request_started                       src/flask/app.py:1048
        -> preprocess_request                    src/flask/app.py:1409
        -> dispatch_request                      src/flask/app.py:993
           -> view function                      src/flask/app.py:1021
        -> finalize_request                      src/flask/app.py:1056
           -> make_response                      src/flask/app.py:1267
           -> process_response                   src/flask/app.py:1441
           -> request_finished                   src/flask/app.py:1081
     -> response(environ, start_response)        src/flask/app.py:1665
     -> AppContext.pop                           src/flask/ctx.py:446
                                                 src/flask/app.py:1677
        -> teardown_request                      src/flask/app.py:1471
        -> teardown_appcontext                   src/flask/app.py:1509
        -> reset _cv_app, appcontext_popped      src/flask/ctx.py:498-502
```

## Configuration loading

There is no automatic `config.py` discovery in the Flask core. Configuration
is assembled from defaults, a small amount of environment-derived state at
construction time, and explicit `app.config.from_*` calls made by application
code. The CLI and `Flask.run` additionally load environment files.

### 1. Defaults and construction-time state

- The complete default key set is `Flask.default_config` at
  `src/flask/app.py:205-235`.
- `App.__init__` chooses the instance path at
  `src/flask/sansio/app.py:301-312` and calls
  `self.make_config(instance_relative_config)` at
  `src/flask/sansio/app.py:317`.
- `make_config` at `src/flask/sansio/app.py:480-494` copies
  `default_config`, sets `DEBUG` from `get_debug_flag()`, and constructs
  `config_class` (default `Config`, declared at
  `src/flask/sansio/app.py:194`). `get_debug_flag` reads `FLASK_DEBUG` at
  `src/flask/helpers.py:28-33`.
- The config root is `app.root_path`, or `app.instance_path` when
  `instance_relative_config=True` (`src/flask/sansio/app.py:489-491`).
  `auto_find_instance_path` locates the instance directory at
  `src/flask/sansio/app.py:508-519`.
- `Config.__init__` stores that root and the defaults at
  `src/flask/config.py:94-100`.

### 2. Explicit loaders on `app.config`

All file-based loaders resolve relative paths against `Config.root_path`.

| Loader | Location | What it loads |
| --- | --- | --- |
| `from_mapping` | `src/flask/config.py:304-321` | A mapping and/or keyword args; only uppercase keys are copied (`src/flask/config.py:314-320`). |
| `from_object` | `src/flask/config.py:218-254` | Uppercase attributes from an object/class, or an import path resolved by `import_string` (`src/flask/config.py:250-254`). |
| `from_pyfile` | `src/flask/config.py:187-216` | Executes a Python file with `exec(compile(...))` and then calls `from_object` (`src/flask/config.py:204-215`). |
| `from_file` | `src/flask/config.py:256-302` | Opens text/binary and delegates parsing to a caller-supplied `load` function, then calls `from_mapping` (`src/flask/config.py:290-302`). |
| `from_envvar` | `src/flask/config.py:102-124` | Reads an environment variable containing a path and delegates to `from_pyfile` (`src/flask/config.py:114-124`). |
| `from_prefixed_env` | `src/flask/config.py:126-185` | Loads sorted `FLASK_*` variables, JSON-decodes values when possible, and supports `__` nested keys (`src/flask/config.py:152-183`). |

`Config.get_namespace` at `src/flask/config.py:323-364` does the reverse: it
extracts a prefixed subset of already-loaded values.

### 3. Config-backed attributes

`ConfigAttribute` descriptors forward attribute access into `app.config` at
`src/flask/config.py:20-47`. They are used for:

- `app.testing` -> `TESTING` at `src/flask/sansio/app.py:206`;
- `app.secret_key` -> `SECRET_KEY` at `src/flask/sansio/app.py:214`;
- `app.permanent_session_lifetime` -> `PERMANENT_SESSION_LIFETIME`, with an
  integer-to-`timedelta` converter, at `src/flask/sansio/app.py:223-226`;
- `app.debug` is a property over `DEBUG` at
  `src/flask/sansio/app.py:550-568`; its setter also updates Jinja's
  `auto_reload` when `TEMPLATES_AUTO_RELOAD` is `None`.

### 4. Environment files and CLI environment variables

`load_dotenv` at `src/flask/cli.py:698-763` merges `.flaskenv`, then `.env`,
then an optional explicit path, and only sets variables that are not already
in `os.environ` (`src/flask/cli.py:745-761`). It is a no-op without
`python-dotenv` (`src/flask/cli.py:732-743`).

It is invoked in two places:

- CLI startup: the eager `-e/--env-file` option is defined at
  `src/flask/cli.py:515-528`, and its callback calls `load_dotenv` at
  `src/flask/cli.py:493-512`.
- `Flask.run`: `src/flask/app.py:718-719`, unless disabled by
  `FLASK_SKIP_DOTENV` via `get_load_dotenv` at
  `src/flask/helpers.py:36-48`.

Other startup environment inputs:

- `FLASK_DEBUG`: read at `src/flask/helpers.py:32-33`; re-applied after
  dotenv loading in `Flask.run` at `src/flask/app.py:721-723`; applied to the
  loaded app by `ScriptInfo.load_app` at `src/flask/cli.py:366-369`.
- `--debug/--no-debug`: writes `FLASK_DEBUG` before the app is loaded so
  factories can observe it (`src/flask/cli.py:468-482`).
- `FLASK_APP`: supplied to the eager `--app` option at
  `src/flask/cli.py:440-465`; `ScriptInfo.load_app` imports that path/factory
  at `src/flask/cli.py:341-356`. If absent, it probes `wsgi.py` and `app.py`
  at `src/flask/cli.py:350-356`.
- Click's `auto_envvar_prefix = "FLASK"` is set at
  `src/flask/cli.py:582-586`, so other CLI options can also be supplied as
  `FLASK_*` environment variables.
- `FLASK_RUN_FROM_CLI`: set at `src/flask/cli.py:667` and read at
  `src/flask/app.py:706` to make `app.run()` a no-op under `flask run`.
- `FLASK_SKIP_DOTENV`: read at `src/flask/helpers.py:43-48`.

### 5. In-repository callers of the config loaders

The core does not call `from_pyfile`, `from_file`, `from_envvar`,
`from_prefixed_env`, or `from_mapping` on the application's behalf. The
bundled callers are application/example code and tests:

- `examples/tutorial/flaskr/__init__.py:9-21` uses `from_mapping`, then
  `from_pyfile("config.py", silent=True)` for instance config, or
  `config.update(test_config)` in tests.
- `examples/celery/src/task_app/__init__.py:9-16` uses `from_mapping` and
  `from_prefixed_env()`.
- `tests/test_config.py:20-45` exercises `from_pyfile` and `from_file`
  (JSON and TOML); `tests/test_config.py:48-107` exercises
  `from_prefixed_env`; `tests/test_config.py:110-158` exercises
  `from_mapping`, `from_object`, and `from_envvar`. The JSON/TOML fixtures
  are `tests/static/config.json` and `tests/static/config.toml`.

### 6. Where loaded configuration is consumed

The main runtime reads of the loaded values are:

| Area | Configuration keys and read sites |
| --- | --- |
| URL binding and host validation | `TRUSTED_HOSTS`, `SERVER_NAME`, `APPLICATION_ROOT`, `PREFERRED_URL_SCHEME` at `src/flask/app.py:527-562`; `SERVER_NAME` for the dev server at `src/flask/app.py:729-748`; test-client defaults at `src/flask/testing.py:65-79`. |
| Debug and error behavior | `DEBUG` at `src/flask/sansio/app.py:550-568`; `TRAP_BAD_REQUEST_ERRORS` at `src/flask/app.py:901-904`; `TRAP_HTTP_EXCEPTIONS` / `TRAP_BAD_REQUEST_ERRORS` at `src/flask/sansio/app.py:911-927`; `PROPAGATE_EXCEPTIONS` at `src/flask/app.py:950-953`. |
| Routing and static/template behavior | `PROVIDE_AUTOMATIC_OPTIONS` at `src/flask/sansio/app.py:634-643`; `SEND_FILE_MAX_AGE_DEFAULT` at `src/flask/app.py:380` and `src/flask/blueprints.py:72`; `TEMPLATES_AUTO_RELOAD` at `src/flask/app.py:484-490`; `EXPLAIN_TEMPLATE_LOADING` at `src/flask/templating.py:60`; `USE_X_SENDFILE` at `src/flask/helpers.py:410`. |
| Request/response limits | `MAX_CONTENT_LENGTH`, `MAX_FORM_MEMORY_SIZE`, `MAX_FORM_PARTS` at `src/flask/wrappers.py:80-86`, `src/flask/wrappers.py:107-113`, and `src/flask/wrappers.py:134-140`; `MAX_COOKIE_SIZE` at `src/flask/wrappers.py:244-255`. |
| Sessions | `SESSION_COOKIE_NAME`, `SESSION_COOKIE_DOMAIN`, `SESSION_COOKIE_PATH`, `SESSION_COOKIE_HTTPONLY`, `SESSION_COOKIE_SECURE`, `SESSION_COOKIE_SAMESITE`, `SESSION_COOKIE_PARTITIONED`, `SESSION_REFRESH_EACH_REQUEST`, `APPLICATION_ROOT`, `PERMANENT_SESSION_LIFETIME`, and `SECRET_KEY_FALLBACKS` at `src/flask/sessions.py:171-247` and `src/flask/sessions.py:303-321`; `SECRET_KEY` is read through the descriptor at `src/flask/sansio/app.py:214`. |

## Three riskiest pieces of code

These are ranked by blast radius and subtlety, not by known open bugs.

### 1. Signature-based compatibility monkeypatching in `Flask.__init_subclass__`

**Location:** `src/flask/app.py:251-306`, with the wrappers at
`src/flask/app.py:84-105`.

Flask 3.2 changed thirteen overridable dispatch methods to take an
`AppContext` first. To keep old subclasses working,
`__init_subclass__` inspects each override's signature
(`src/flask/app.py:257-297`) and, when it looks like the old shape, wraps the
subclass method with `remove_ctx` and replaces the corresponding method on the
`Flask` base class with `add_ctx(base_method)`
(`src/flask/app.py:305-306`).

Why this is risky:

- It mutates the shared `Flask` base class, so defining one legacy subclass
  changes dispatch for other subclasses and for plain `Flask` instances in
  the same process.
- `base_method` is read from `Flask` at `src/flask/app.py:272`, after earlier
  legacy subclasses may already have replaced it. Repeated legacy subclass
  definitions can therefore stack wrappers; behavior depends on class
  definition order.
- The detection assumes a normal, inspectable Python function with a usable
  `__name__` (`src/flask/app.py:272` and `src/flask/app.py:279`). Callable
  objects, builtins, or heavily decorated overrides can break class creation
  or be wrapped incorrectly.

This is the most fragile extension-facing code in the request path: a custom
subclass of `Flask` is enough to trigger it.

### 2. The merged `AppContext.push` / `AppContext.pop` state machine

**Location:** `src/flask/ctx.py:416-444` and `src/flask/ctx.py:446-504`;
session loading is at `src/flask/ctx.py:381-393`, and copied/streaming
contexts use it at `src/flask/ctx.py:201-206` and
`src/flask/helpers.py:126-148`.

Flask 3.2 merged the app and request contexts, so this code now owns context
activation, nested-push accounting, session opening, URL matching, all
teardown callbacks, and `ContextVar` restoration.

Why this is risky:

- `push` increments `_push_count` before checking whether the context is
  already active (`src/flask/ctx.py:428-431`), while `pop` decrements and
  returns early when the count remains positive (`src/flask/ctx.py:481-484`).
  Correct behavior depends on every push being paired exactly. Streaming
  (`with ctx` in `src/flask/helpers.py:133-148`) and copied contexts
  (`src/flask/ctx.py:201-206`) deliberately hold contexts across the normal
  request boundary, so an unbalanced push/pop can leak an active context or
  skip teardown.
- Session loading happens inside `push` before URL matching
  (`src/flask/ctx.py:436-444`). A failing custom session backend therefore
  raises before dispatch begins, and every request pays the session-opening
  cost even if it never touches `session`.
- `pop` performs teardown, closes the request, resets the context variable,
  and sends the final signal while aggregating errors
  (`src/flask/ctx.py:486-504`). A teardown error can therefore surface after
  the response has been produced, and multiple failures are raised together
  as a `BaseExceptionGroup` from `src/flask/helpers.py:676-679`.

Changes here affect every request, CLI command, test, and streaming response.

### 3. The `wsgi_app` exception/response/teardown boundary

**Location:** `src/flask/app.py:1653-1677`, together with
`src/flask/app.py:916-971` (`handle_exception`) and
`src/flask/ctx.py:486-504` (teardown during `pop`).

This small block is the last line of defense for every request, and its
ordering is easy to get wrong:

- Request-context construction is outside the `try`: `ctx =
  self.request_context(environ)` is at `src/flask/app.py:1653`, before the
  `try` at `src/flask/app.py:1655`. `AppContext.__init__` only converts
  `HTTPException` from `create_url_adapter` into `routing_exception`
  (`src/flask/ctx.py:325-329`). Any other exception from a custom request
  class or URL adapter escapes Flask's `handle_exception`, logging, and
  `got_request_exception` signal entirely.
- Only exceptions from `ctx.push()` and `full_dispatch_request()` are routed
  to `handle_exception` (`src/flask/app.py:1657-1661`). The response callable
  is then invoked at `src/flask/app.py:1665`, and teardown runs in `finally`
  at `src/flask/app.py:1677`. If `ctx.pop()` raises (for example because
  teardown callbacks raised and were aggregated at
  `src/flask/ctx.py:486-504`), that error supersedes the normal return after
  the response callable has already been invoked.
- The deprecated `should_ignore_error` hook can clear the error before it is
  passed to teardown (`src/flask/app.py:1670-1675`), which changes what
  teardown callbacks observe.

Any change to this block should be checked against: exceptions during context
creation, errors in error handlers, streaming responses, debugger context
preservation, and teardown failures.