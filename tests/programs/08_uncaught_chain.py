class ConfigError(Exception):
    pass

def load():
    try:
        return {"a": 1}["b"]
    except KeyError as error:
        raise ConfigError("missing setting") from error

try:
    load()
except ConfigError:
    int("zz")
