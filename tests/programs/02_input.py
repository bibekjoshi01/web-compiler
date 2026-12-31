name = input("Name: ")
age = int(input("Age: "))
print(f"{name} will be {age + 1} next year")
numbers = list(map(int, input("Numbers: ").split()))
print("Sum", sum(numbers), "Max", max(numbers))
empty = input()
print(repr(empty))
try:
    int(input("Bad: "))
except ValueError as e:
    print("Error:", e)
try:
    input("No more: ")
except EOFError as e:
    print("\nEOF:", e)
