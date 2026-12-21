from pathlib import Path
from fontTools import subset
import sys
s=''.join(f.read_text() for f in Path('src').glob('*') if f.is_file())
subset.main([sys.argv[1],'--text='+''.join(sorted(set(c for c in s if ord(c)>255))),'--flavor=woff2','--output-file=public/hk.woff2'])
