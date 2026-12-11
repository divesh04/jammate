"""Download the pinned official small0 checkpoint and export it for the browser."""
import hashlib
from pathlib import Path
import subprocess
import sys
import urllib.request

here = Path(__file__).resolve().parent
output = Path(sys.argv[1]).resolve() if len(sys.argv) > 1 else here / 'beatthis-model'
output.mkdir(parents=True, exist_ok=True)
checkpoint = output / 'small0.ckpt'
digest = '6074be2c4d490c5f6101fcc374a1ec72ae93456e23bb6019783b849f5dc7d47b'
if not checkpoint.exists():
    with urllib.request.urlopen('https://cloud.cp.jku.at/public.php/dav/files/7ik4RrBKTS273gp/small0.ckpt', timeout=90) as response:
        data = response.read()
    if hashlib.sha256(data).hexdigest() != digest:
        raise RuntimeError('Official small0 checkpoint checksum mismatch')
    checkpoint.write_bytes(data)
if hashlib.sha256(checkpoint.read_bytes()).hexdigest() != digest:
    raise RuntimeError('Local small0 checkpoint checksum mismatch')
subprocess.run([sys.executable, str(here / 'export-beatthis.py'), '--checkpoint', str(checkpoint), '--output', str(output)], check=True)
