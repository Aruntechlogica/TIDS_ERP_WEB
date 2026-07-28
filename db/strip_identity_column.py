"""
Strip an identity column from an Oracle export script.

Exports from SQL Developer include identity columns (MS_SYS_ID, CURR_SYS_ID,
DIVN_SYS_ID …) even though Oracle generates them. Re-running such a script on
another database either collides with existing ids or fights the sequence, so
the column is better dropped and left to the database.

The column is not always in the same position — this dump has several different
column lists — so the value has to be removed by INDEX, not by pattern. Hence a
parser rather than a sed one-liner.

Usage:
    python db/strip_identity_column.py FM_MAIN_SUB.sql MS_SYS_ID
    python db/strip_identity_column.py FM_MAIN_SUB.sql MS_SYS_ID -o cleaned.sql

Writes <input>.stripped.sql unless -o is given. The input file is never modified.
"""
import argparse
import re
import sys


def split_top_level(text: str) -> list[str]:
    """Split a comma-separated list, ignoring commas inside quotes or brackets."""
    parts, depth, quoted, current = [], 0, False, []
    i = 0
    while i < len(text):
        ch = text[i]
        if quoted:
            current.append(ch)
            if ch == "'":
                # '' is an escaped quote inside a literal, not the end of it.
                if i + 1 < len(text) and text[i + 1] == "'":
                    current.append(text[i + 1])
                    i += 1
                else:
                    quoted = False
        elif ch == "'":
            quoted = True
            current.append(ch)
        elif ch == '(':
            depth += 1
            current.append(ch)
        elif ch == ')':
            depth -= 1
            current.append(ch)
        elif ch == ',' and depth == 0:
            parts.append(''.join(current))
            current = []
        else:
            current.append(ch)
        i += 1
    parts.append(''.join(current))
    return parts


def strip(sql: str, column: str) -> tuple[str, int, int]:
    """Return (cleaned sql, statements changed, statements skipped)."""
    pattern = re.compile(
        r'(Insert\s+into\s+[^\s(]+\s*\()(.*?)(\)\s*Values\s*\()(.*?)(\)\s*;)',
        re.IGNORECASE | re.DOTALL)
    changed = skipped = 0

    def replace(m: re.Match) -> str:
        nonlocal changed, skipped
        head, cols_raw, mid, vals_raw, tail = m.groups()
        cols = split_top_level(cols_raw)
        vals = split_top_level(vals_raw)

        idx = next((i for i, c in enumerate(cols)
                    if c.strip().upper() == column.upper()), None)
        if idx is None:
            return m.group(0)                      # column not in this statement

        if len(cols) != len(vals):
            # Mismatched counts mean the parse is unreliable — leave it alone
            # rather than silently corrupting the data.
            skipped += 1
            return m.group(0)

        del cols[idx]
        del vals[idx]
        changed += 1
        return (f"{head}{', '.join(c.strip() for c in cols)}{mid}"
                f"{', '.join(v.strip() for v in vals)}{tail}")

    return pattern.sub(replace, sql), changed, skipped


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__,
                                 formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('file')
    ap.add_argument('column')
    ap.add_argument('-o', '--out')
    args = ap.parse_args()

    with open(args.file, encoding='utf-8', errors='replace') as f:
        sql = f.read()

    cleaned, changed, skipped = strip(sql, args.column)

    out = args.out or re.sub(r'\.sql$', '', args.file, flags=re.I) + '.stripped.sql'
    with open(out, 'w', encoding='utf-8') as f:
        f.write(cleaned)

    print(f'{changed} statement(s) stripped of {args.column.upper()} -> {out}')
    if skipped:
        print(f'WARNING: {skipped} statement(s) left untouched '
              f'(column/value count mismatch). Check them by hand.', file=sys.stderr)
    remaining = len(re.findall(args.column, cleaned, re.I))
    if remaining:
        print(f'WARNING: {args.column.upper()} still appears {remaining} time(s).',
              file=sys.stderr)
    return 0


if __name__ == '__main__':
    raise SystemExit(main())
