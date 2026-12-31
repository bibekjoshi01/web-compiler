import asyncio, time
async def work(n, d):
    await asyncio.sleep(d); print("done", n); return n * 2
async def ticker():
    for i in range(3): yield i; await asyncio.sleep(0)
async def main():
    s = time.perf_counter()
    print(await asyncio.gather(work(1, .1), work(2, .05), work(3, .08)))
    print(time.perf_counter() - s < .2)
    async with asyncio.TaskGroup() as g: t = g.create_task(work(4, .01))
    print(t.result(), [x async for x in ticker()])
    try: await asyncio.wait_for(work(5, 5), .05)
    except TimeoutError: print("timeout")
    q = asyncio.Queue()
    async def prod():
        for i in range(3): await q.put(i)
        await q.put(None)
    async def cons():
        while (x := await q.get()) is not None: print("got", x)
    await asyncio.gather(prod(), cons())
asyncio.run(main())
