import json
with open("deps.json") as f:
    data = json.load(f)
for pkg in data.get("install", []):
    print(f"{pkg['metadata']['name']}=={pkg['metadata']['version']}")
