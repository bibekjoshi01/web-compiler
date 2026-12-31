"""Makes asyncio block like it does on a PC."""

import asyncio

from .streams import sleep


class _Selector:
    def select(self, timeout):
        sleep(3600 if timeout is None else max(timeout, 0))
        return ()


class Loop(asyncio.BaseEventLoop):
    """An ordinary blocking loop, so asyncio.run() works as it does on a PC."""

    def __init__(self):
        super().__init__()
        self._selector = _Selector()

    def _process_events(self, events):
        pass

    def _write_to_self(self):
        pass


class Policy(asyncio.events._BaseDefaultEventLoopPolicy):
    _loop_factory = Loop


_cell_loop = None


def run_coroutine(coroutine):
    global _cell_loop
    if _cell_loop is None or _cell_loop.is_closed():
        _cell_loop = Loop()
    task = _cell_loop.create_task(coroutine)
    try:
        return _cell_loop.run_until_complete(task)
    except KeyboardInterrupt:
        task.cancel()
        raise
