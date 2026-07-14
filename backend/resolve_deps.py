import json, subprocess, sys, os

# Generate full dependency report including transitive deps
result = subprocess.run([sys.executable, "-m", "pip", "install", "-r", "requirements.txt", 
    "--dry-run", "--report", "deps_full.json", "--ignore-installed"], 
    capture_output=True, text=True)
if result.returncode != 0:
    print(result.stderr)

with open("deps_full.json", encoding="utf-8") as f:
    data = json.load(f)

# Get all package names and versions
packages = []
for pkg in data.get("install", []):
    name = pkg["metadata"]["name"]
    version = pkg["metadata"]["version"]
    packages.append(f"{name}=={version}")

print(f"Total packages: {len(packages)}")
# Write pinned requirements
with open("requirements-pinned.txt", "w") as f:
    f.write("\n".join(packages) + "\n")

print("Pinned requirements written to requirements-pinned.txt")
