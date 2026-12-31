export const STARTER = `# Write your Python code here, then press Run.

name = input("What is your name? ")
print(f"Hello, {name}!")
`

export const examples = [
  { label: 'Guess the number', file: 'guess.py', code: `import random

secret = random.randint(1, 20)
tries = 0

print("I am thinking of a number from 1 to 20.")

while True:
    answer = input("Your guess: ")
    if not answer.isdigit():
        print("Please type a whole number.")
        continue

    guess = int(answer)
    tries += 1

    if guess < secret:
        print("Too low.")
    elif guess > secret:
        print("Too high.")
    else:
        print(f"Correct! You needed {tries} tries.")
        break
` },
  { label: 'Classes: bank account', file: 'bank.py', code: `class Account:
    def __init__(self, owner, balance=0):
        self.owner = owner
        self.balance = balance

    def deposit(self, amount):
        self.balance += amount

    def withdraw(self, amount):
        if amount > self.balance:
            raise ValueError("Not enough money in the account")
        self.balance -= amount

    def __str__(self):
        return f"{self.owner}: {self.balance}"


class SavingsAccount(Account):
    def add_interest(self, rate):
        self.deposit(self.balance * rate)


account = SavingsAccount("Asha", 1000)
account.deposit(500)
account.add_interest(0.05)
print(account)

try:
    account.withdraw(5000)
except ValueError as error:
    print("Error:", error)
` },
  { label: 'Files: save notes', file: 'notes.py', code: `# Each run adds a note to notes.txt. Look for it in the Files tab.

note = input("Write a note: ")

with open("notes.txt", "a") as file:
    file.write(note + "\\n")

print("\\nAll your notes:")
with open("notes.txt") as file:
    for number, line in enumerate(file, start=1):
        print(f"{number}. {line.strip()}")
` },
  { label: 'Chart', file: 'chart.py', code: `import matplotlib.pyplot as plt

days = ["Mon", "Tue", "Wed", "Thu", "Fri"]
hours = [2, 3, 2.5, 4, 3.5]

plt.figure(figsize=(6, 3.5))
plt.plot(days, hours, marker="o")
plt.title("Study hours")
plt.ylabel("Hours")
plt.show()
` },
]
