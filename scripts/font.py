from pathlib import Path
from fontTools import subset
import sys
# Intl.DateTimeFormat generates these characters for the zh-HK disclaimer.
s='年月日'+''.join(f.read_text() for f in Path('src').glob('*') if f.is_file())
subset.main([sys.argv[1],'--text='+''.join(sorted(set(c for c in s if ord(c)>255))),'--flavor=woff2','--output-file=public/hk.woff2'])
