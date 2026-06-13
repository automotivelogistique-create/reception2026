#!/usr/bin/env python3
'''Reassemble Docker images from split parts'''
import os, pathlib

DIR = pathlib.Path(__file__).parent

# Reassemble backend
parts = sorted([f for f in os.listdir(DIR) if f.startswith('reception_backend_part_')])
if parts:
    with open(DIR / 'reception_backend.tar.gz', 'wb') as out:
        for p in parts:
            with open(DIR / p, 'rb') as f:
                out.write(f.read())
    print(f'Backend reassembled: reception_backend.tar.gz')
    
    # Load into Docker
    import subprocess
    subprocess.run(['docker', 'load', '-i', str(DIR / 'reception_backend.tar.gz')])
else:
    print('No backend parts found')

# Nginx is already whole
nginx = DIR / 'reception_nginx.tar.gz'
if nginx.exists():
    import subprocess
    subprocess.run(['docker', 'load', '-i', str(nginx)])
    print(f'Loaded: {nginx}')
