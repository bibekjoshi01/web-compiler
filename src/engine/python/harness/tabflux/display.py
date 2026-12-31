"""Rich output: tables, images, charts and the common parts of IPython.display."""

import base64
import io
import json
import sys
import types

import _tabflux_js as host

from . import config
from .streams import flush


def show_figure(figure):
    data = io.BytesIO()
    figure.savefig(data, format="png", dpi=figure.dpi * 2, bbox_inches="tight")
    png = data.getvalue()
    # Drawn at double size for sharp screens; the width is in the PNG header.
    width = int.from_bytes(png[16:20], "big") // 2
    emit({"image/png": base64.b64encode(png).decode(), "text/plain": repr(figure)}, {"image/png": {"width": width}})


def emit(data, metadata=None, count=None):
    flush()
    host.display(json.dumps(data), json.dumps(metadata or {}), count)


REPRS = {
    "text/html": "_repr_html_",
    "text/markdown": "_repr_markdown_",
    "text/latex": "_repr_latex_",
    "image/svg+xml": "_repr_svg_",
    "image/png": "_repr_png_",
    "image/jpeg": "_repr_jpeg_",
}


def bundle(value):
    text = repr(value)
    if len(text) > 80 and type(value) in (list, tuple, dict, set, frozenset):
        import pprint

        text = pprint.pformat(value, width=79, compact=True, sort_dicts=False)
    if len(text) > 100_000:
        text = text[:100_000] + "…"
    data = {"text/plain": text}
    if not isinstance(value, type):
        for mime, method in REPRS.items():
            method = getattr(value, method, None)
            made = method() if callable(method) else None
            if isinstance(made, tuple):
                made = made[0]
            if made:
                data[mime] = base64.b64encode(made).decode() if isinstance(made, bytes) else str(made)
    return data


def is_figure(value):
    module = sys.modules.get("matplotlib.figure")
    return module is not None and isinstance(value, module.Figure)


def display(*values, **_):
    for value in values:
        if is_figure(value):
            show_figure(value)
        elif config.in_notebook:
            emit(bundle(value))
        else:
            print(repr(value))


def show_figures():
    helpers = sys.modules.get("matplotlib._pylab_helpers")
    if helpers and helpers.Gcf.get_num_fig_managers():
        sys.modules["matplotlib.pyplot"].show()


def install_ipython():
    """The parts of IPython.display that notebooks for learners use."""
    module = types.ModuleType("IPython.display")

    def kind(name, method):
        def init(self, data="", *_, **__):
            self.data = data

        return type(name, (), {"__init__": init, method: lambda self: self.data, "__repr__": lambda self: f"<{name} object>"})

    module.HTML = kind("HTML", "_repr_html_")
    module.Markdown = kind("Markdown", "_repr_markdown_")
    module.SVG = kind("SVG", "_repr_svg_")

    class Image:
        def __init__(self, data=None, filename=None, **_):
            if filename or isinstance(data, str):
                with open(filename or data, "rb") as file:
                    data = file.read()
            self.data = data

        def _repr_png_(self):
            return self.data if self.data[:4] == b"\x89PNG" else None

        def _repr_jpeg_(self):
            return self.data if self.data[:2] == b"\xff\xd8" else None

    def clear_output(wait=False):
        flush()
        host.clear()

    module.Image = Image
    module.display = display
    module.clear_output = clear_output
    package = types.ModuleType("IPython")
    package.__path__ = []
    package.display = module
    package.get_ipython = lambda: None
    package.version_info = (9, 0, 0)  # matplotlib checks this.
    sys.modules["IPython"] = package
    sys.modules["IPython.display"] = module
