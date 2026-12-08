"""Draw original paper illustrations for transactional emails (Pillow)."""
from pathlib import Path
from PIL import Image, ImageDraw

OUT = Path(__file__).resolve().parents[1] / 'public' / 'branding' / 'mail'
OUT.mkdir(parents=True, exist_ok=True)
for motif in ['banned', 'restored', 'removed', 'report', 'support']:
    bg = '#e9ded1' if motif in ['banned', 'removed'] else '#e0e6dc'
    im = Image.new('RGB', (1160, 360), bg)
    d = ImageDraw.Draw(im)
    ink, paper, rust = '#394c42', '#faf8f0', '#94462f'
    # Quiet printer's rules frame the editorial illustration.
    d.line((64, 180, 300, 180), fill='#b9b9a7', width=2)
    d.line((860, 180, 1096, 180), fill='#b9b9a7', width=2)
    if motif in ['banned', 'restored']:
        gap = 28 if motif == 'banned' else 3
        edge = [(578 + (8 if i % 2 else -8), 42 + i * 19) for i in range(15)]
        d.polygon([(398-gap,42),(570-gap,42)] + [(x-gap,y) for x,y in edge] + [(398-gap,308)], fill=paper)
        d.polygon([(590+gap,42),(764+gap,42),(764+gap,308)] + [(x+gap,y) for x,y in reversed(edge)], fill=paper)
        for y in range(94, 270, 29):
            d.line((424-gap,y,538-gap,y), fill='#b5b7a5', width=3)
            d.line((622+gap,y,734+gap,y), fill='#b5b7a5', width=3)
        if motif == 'restored':
            for y in [103, 207]:
                d.polygon([(548,y+5),(614,y-5),(619,y+31),(553,y+41)], fill='#c4ceaf')
            d.line((702,65,702,133,721,119,740,133,740,65), fill=ink, width=5)
        else:
            d.polygon([(747,235),(808,226),(825,284),(761,300)], fill=rust)
            d.line((765,262,804,253), fill=paper, width=5)
    elif motif == 'support':
        d.polygon([(408,131),(580,35),(752,131),(752,299),(408,299)], fill='#becab5')
        d.rectangle((441,68,719,251), fill=paper)
        for y in [107,137,167]: d.line((477,y,676,y), fill='#a7af9a', width=3)
        d.polygon([(408,131),(580,233),(752,131),(752,299),(408,299)], fill='#cbd4bf')
        d.line((408,299,555,206), fill='#9baa8f', width=2)
        d.line((752,299,605,206), fill='#9baa8f', width=2)
        d.ellipse((557,228,603,274), fill=rust)
        d.line((570,251,580,260,592,241), fill=paper, width=3)
    else:
        d.rectangle((422,57,750,317), fill='#c6c7b5')
        d.rectangle((407,40,735,299), fill=paper)
        for y in range(94,255,32): d.line((447,y,689,y), fill='#b3b8a5', width=3)
        if motif == 'removed':
            d.rectangle((440,151,698,197), fill='#ead5c7')
            d.line((450,174,687,174), fill=rust, width=5)
            d.line((760,81,760,254), fill=rust, width=10)
            d.polygon([(755,254),(765,254),(760,273)], fill=ink)
        else:
            d.polygon([(647,40),(695,40),(695,141),(671,126),(647,141)], fill=ink)
            d.ellipse((681,220,771,310), fill=ink)
            d.line((704,264,721,280,749,248), fill=paper, width=6)
    im.resize((1160,360), Image.Resampling.LANCZOS).save(OUT / f'{motif}.png', optimize=True)
