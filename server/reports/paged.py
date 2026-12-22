"""Render only STAMPY's server-generated HTML. No remote or file resources."""
import json
import os
import sys
from weasyprint import CSS, HTML
from weasyprint.urls import URLFetcher

if os.getuid() == 0:
    raise SystemExit(1)

payload = json.load(sys.stdin)
# CSS has no access to untrusted strings except the escaped footer literal.
label = ''.join('\\%x ' % ord(c) for c in payload['footer'][:128])
css = """
@page {
 size: A4;
 margin: .55in .6in .65in;
 @bottom-left { font: 8px Pretendard,sans-serif; color: #6f5e66; content: "%s"; }
 @bottom-right { font: 8px sans-serif; color: #6f5e66; content: counter(page) " / " counter(pages); }
}
body { overflow-wrap: anywhere }
/* Limit variable-font instances without losing heading emphasis. */
th, .brand, h1, h2, h3, b, strong { font-weight: 700 !important }
table.wide { table-layout: fixed }
table.wide .n { white-space: normal }
h2, h3 { break-after: avoid }
""" % label
fetcher = URLFetcher(allowed_protocols=['data'])
doc = HTML(string=payload['html'], url_fetcher=fetcher)
sys.stdout.buffer.write(doc.write_pdf(stylesheets=[CSS(string=css, url_fetcher=fetcher)]))
