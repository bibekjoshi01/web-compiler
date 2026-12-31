def average(items):
    return sum(items) / len(items)

def report(data):
    for name, marks in data.items():
        print(name, average(marks))

report({"Asha": [80, 90], "Ravi": []})
