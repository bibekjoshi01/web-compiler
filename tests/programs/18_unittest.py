import doctest, unittest
def add(a, b):
    """
    >>> add(1, 2)
    3
    """
    return a + b
class T(unittest.TestCase):
    def setUp(self): self.x = 1
    def test_ok(self): self.assertEqual(add(1, 1), 2)
    def test_raises(self):
        with self.assertRaises(TypeError): add(1, "a")
print(doctest.testmod())
r = unittest.TextTestRunner(stream=open("log.txt", "w")).run(unittest.defaultTestLoader.loadTestsFromTestCase(T))
print(r.testsRun, r.wasSuccessful())
unittest.main(argv=["x", "T.test_ok"], exit=False, verbosity=0, testRunner=unittest.TextTestRunner(stream=open("log2.txt", "w")))
