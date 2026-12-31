import importlib, os, sys
os.makedirs("shop", exist_ok=True)
open("shop/__init__.py", "w").write("from .cart import Cart\nVERSION = 2\n")
open("shop/cart.py", "w").write("class Cart:\n    def __init__(self): self.items = []\n    def total(self): return sum(self.items)\nif __name__ == '__main__': print('no')\n")
open("helper.py", "w").write("print('helper loaded')\nPI = 3\ndef area(r): return PI * r * r\n")
import helper, helper
from helper import area as a
from shop import Cart, VERSION
import shop.cart as sc
c = Cart(); c.items += [2, 3]
print(a(2), c.total(), VERSION, sc.__name__, helper.__name__, os.path.basename(__file__))
importlib.reload(helper)
try: import no_such_module_here
except ModuleNotFoundError as e: print(e)
