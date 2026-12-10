from pathlib import Path
import json,html
from reportlab.pdfgen import canvas
from reportlab.platypus import SimpleDocTemplate,Paragraph,Spacer,Table,TableStyle,Image,PageBreak,KeepTogether
from reportlab.lib.styles import getSampleStyleSheet,ParagraphStyle
from reportlab.lib.enums import TA_LEFT
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from PIL import Image as PILImage
ROOT=Path(__file__).resolve().parents[1];OUT=ROOT/'outputs';CH=json.loads((OUT/'manual-conteudo.json').read_text(encoding='utf-8'))
def esc(t):return html.escape(str(t))
nav=''.join(f'<a href="#{c["id"]}"><span>{i:02}</span>{esc(c["title"])}</a>' for i,c in enumerate(CH,1))
def block_html(b):
 k=b['kind']
 if k=='p':return '<p>'+esc(b['text'])+'</p>'
 if k=='h':return '<h3>'+esc(b['text'])+'</h3>'
 if k=='note':return '<aside class="note">'+esc(b['text'])+'</aside>'
 if k=='steps':return '<ol class="steps">'+''.join('<li>'+esc(x)+'</li>' for x in b['items'])+'</ol>'
 if k=='table':return '<div class="tableWrap"><table><thead><tr>'+''.join('<th>'+esc(x)+'</th>' for x in b['headers'])+'</tr></thead><tbody>'+''.join('<tr>'+''.join('<td>'+esc(x)+'</td>' for x in row)+'</tr>' for row in b['rows'])+'</tbody></table></div>'
 if k=='image':return f'<figure><a href="manual-assets/{b["file"]}" target="_blank" rel="noopener"><img src="manual-assets/{b["file"]}" alt="{esc(b["caption"])}" loading="lazy"></a><figcaption>{esc(b["caption"])} Clique na imagem para ampliar.</figcaption></figure>'
sections=''.join(f'<section class="chapter" id="{c["id"]}"><span class="chapterNumber">CAPÍTULO {i:02}</span><h2>{esc(c["title"])}</h2><p class="subtitle">{esc(c["subtitle"])}</p>'+''.join(block_html(b) for b in c['blocks'])+'</section>' for i,c in enumerate(CH,1))
css="""*{box-sizing:border-box}html{scroll-behavior:smooth}body{margin:0;font:16px/1.7 'Segoe UI',Arial,sans-serif;color:#243249;background:#eef2f6}header{background:#132338;color:#fff;padding:28px 36px;display:flex;justify-content:space-between;align-items:center;gap:24px}header h1{font-size:26px;line-height:1.3;margin:0 0 6px;font-weight:600}header p{margin:0;color:#9fb6d3;font-size:13px}.headerActions{display:flex;gap:10px;flex-wrap:wrap}.headerActions a{padding:10px 16px;border:1px solid #7595ba;border-radius:5px;color:#fff;text-decoration:none;font-size:13px}.headerActions a.primary{background:#b7dcff;color:#122c49;border-color:#b7dcff}.layout{display:grid;grid-template-columns:290px minmax(0,1fr);max-width:1480px;margin:auto;align-items:start}nav{position:sticky;top:0;max-height:100dvh;overflow:auto;padding:24px 16px}nav label{display:block;font-size:12px;color:#61748b;margin-bottom:8px}nav input{width:100%;padding:10px;border:1px solid #c5d1df;border-radius:5px;font:14px 'Segoe UI',sans-serif;background:#fff}nav a{display:flex;gap:10px;align-items:start;padding:9px 10px;color:#52667e;text-decoration:none;font-size:12px;line-height:1.5;border-radius:4px}nav a:hover{background:#dce7f4;color:#0e518f}nav a span{color:#7a9bbb;font-family:Consolas,monospace}main{min-width:0;padding:24px 32px 60px}.chapter{padding:36px 40px;background:white;border:1px solid #dce3eb;border-radius:7px;margin-bottom:24px;scroll-margin-top:18px;box-shadow:0 3px 12px #18304704}.chapterNumber{color:#307ab9;font:11px Consolas,monospace;letter-spacing:1.5px}h2{font-size:28px;line-height:1.3;color:#15263e;margin:8px 0 10px;font-weight:600}.subtitle{font-size:14px!important;color:#71859c!important;margin:0 0 24px!important}h3{margin:28px 0 10px;font-size:19px;line-height:1.4;font-weight:600;color:#1c3c60}p{margin:14px 0}figure{margin:24px 0}figure img{display:block;width:100%;height:auto;border-radius:4px;border:1px solid #cbd6e2}figure img[src$='jogador-terminal.png']{max-height:670px;width:auto;max-width:100%;margin:auto}figcaption{color:#7689a0;font-size:12px;line-height:1.6;margin:10px 0}.note{margin:22px 0;padding:16px 20px;border-left:3px solid #4e95d0;background:#edf5fc;color:#355472;font-size:14px;line-height:1.7}.tableWrap{overflow:auto;margin:20px 0}table{width:100%;border-collapse:collapse;font-size:14px;line-height:1.6}th{text-align:left;background:#e8eff7;color:#2f5379;font-weight:600;padding:12px 14px}td{vertical-align:top;padding:12px 14px;border-bottom:1px solid #dce3eb}tr:nth-child(even)td{background:#fafbfd}.steps{padding-left:28px;margin:16px 0}.steps li{padding:0 0 14px 10px}.steps li::marker{font-weight:600;color:#307ab9}footer{text-align:center;padding:24px;color:#7b8ba0;font-size:12px}.empty{padding:24px;background:#fff;border:1px solid #dce3eb;border-radius:7px}[hidden]{display:none!important}@media(max-width:900px){.layout{grid-template-columns:1fr}nav{position:static;max-height:300px;border-bottom:1px solid #dce3eb}main{padding:20px 16px}.chapter{padding:24px}header{padding:22px;flex-direction:column;align-items:start}h2{font-size:24px}td,th{padding:10px;font-size:12px}}@media print{body{background:#fff}.layout{display:block}header,nav,footer,.empty{display:none}main{padding:0}.chapter{border:0;box-shadow:none;padding:0;border-radius:0;break-before:page}.chapter:first-child{break-before:auto}figure,table,.note{break-inside:avoid}h2,h3{break-after:avoid}figure img{max-height:270px;width:auto;max-width:100%;margin:auto}}
"""
js="""const input=document.getElementById('manualSearch');input.addEventListener('input',()=>{const q=input.value.normalize('NFD').replace(/[\\u0300-\\u036f]/g,'').toLowerCase();let found=0;document.querySelectorAll('.chapter').forEach(ch=>{const match=ch.textContent.normalize('NFD').replace(/[\\u0300-\\u036f]/g,'').toLowerCase().includes(q);ch.hidden=!match;if(match)found++;document.querySelector('nav a[href="#'+ch.id+'"]').hidden=!match;});document.getElementById('noResults').hidden=found>0;});"""
page=f'<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="icon" href="data:,"><title>Manual do usuário do Montanha Bomb System</title><link rel="stylesheet" href="manual-usuario.css?v=20261013-1"><script src="manual-usuario.js?v=20261013-1" defer></script></head><body><header><div><h1>Manual do usuário do Montanha Bomb System</h1><p>Controle, Artefato e Jogador • Bomba, Captura de dados e Dominação • Revisão 13 de outubro de 2026</p></div><div class="headerActions"><a class="primary" href="manual-do-usuario.pdf" download>Baixar PDF</a><a href="teste-integrado.html">Abrir laboratório</a></div></header><div class="layout"><nav aria-label="Capítulos do manual"><label for="manualSearch">Buscar assunto ou comando</label><input id="manualSearch" type="search" placeholder="Exemplo: senha, captura, email">{nav}</nav><main><p id="noResults" class="empty" hidden>Nenhum capítulo encontrado. Tente outro termo.</p>{sections}</main></div><footer>Manual baseado nas interfaces atuais. Imagens capturadas em operação local de demonstração.</footer></body></html>'
(OUT/'manual-usuario.html').write_text(page,encoding='utf-8');(OUT/'manual-usuario.css').write_text(css,encoding='utf-8');(OUT/'manual-usuario.js').write_text(js,encoding='utf-8')
# Build the printable PDF from the same content used by the web manual.
for name,file in [('Segoe','segoeui.ttf'),('SegoeBold','segoeuib.ttf')]:pdfmetrics.registerFont(TTFont(name,'C:/Windows/Fonts/'+file))
pdfmetrics.registerFontFamily('Segoe',normal='Segoe',bold='SegoeBold',italic='Segoe',boldItalic='SegoeBold')
W,H=A4;M=42;CW=W-2*M
styles={
 'title':ParagraphStyle('title',fontName='SegoeBold',fontSize=21,leading=26,textColor=colors.HexColor('#15263e'),spaceAfter=8),
 'subtitle':ParagraphStyle('subtitle',fontName='Segoe',fontSize=10,leading=14,textColor=colors.HexColor('#647991'),spaceAfter=16),
 'body':ParagraphStyle('body',fontName='Segoe',fontSize=10.2,leading=14.1,textColor=colors.HexColor('#263449'),spaceAfter=9),
 'heading':ParagraphStyle('heading',fontName='SegoeBold',fontSize=12.2,leading=16,textColor=colors.HexColor('#254c74'),spaceBefore=8,spaceAfter=6,keepWithNext=True),
 'cell':ParagraphStyle('cell',fontName='Segoe',fontSize=9.2,leading=12.3,textColor=colors.HexColor('#263449')),
 'thead':ParagraphStyle('thead',fontName='SegoeBold',fontSize=9.2,leading=12.3,textColor=colors.white),
 'caption':ParagraphStyle('caption',fontName='Segoe',fontSize=8.4,leading=11,textColor=colors.HexColor('#687d95'),spaceAfter=9),
 'note':ParagraphStyle('note',fontName='Segoe',fontSize=9.4,leading=13.2,textColor=colors.HexColor('#355472')),
 'kicker':ParagraphStyle('kicker',fontName='Segoe',fontSize=8.5,leading=12,textColor=colors.HexColor('#307ab9'),spaceAfter=6)
}
class NumberedCanvas(canvas.Canvas):
 def __init__(self,*a,**k):super().__init__(*a,**k);self.states=[]
 def showPage(self):self.states.append(dict(self.__dict__));self._startPage()
 def save(self):
  total=len(self.states)
  for state in self.states:
   self.__dict__.update(state);self.setFont('Segoe',8);self.setFillColor(colors.HexColor('#647991'));self.drawString(M,22,'Montanha Bomb System - Manual do usuário');self.drawRightString(W-M,22,f'{self._pageNumber} / {total}');super().showPage()
  super().save()
def header(canv,doc):
 canv.saveState();canv.setFillColor(colors.HexColor('#647991'));canv.setFont('Segoe',8);canv.drawString(M,H-26,'CONTROLE  /  ARTEFATO  /  JOGADOR');canv.drawRightString(W-M,H-26,'REVISÃO 13 OUT 2026');canv.restoreState()
story=[]
for index,c in enumerate(CH,1):
 if index>1:story.append(PageBreak())
 story.extend([Paragraph(f'CAPÍTULO {index:02}',styles['kicker']),Paragraph(esc(c['title']),styles['title']),Paragraph(esc(c['subtitle']),styles['subtitle'])])
 for b in c['blocks']:
  k=b['kind']
  if k in ['p','h']:story.append(Paragraph(esc(b['text']),styles['body' if k=='p' else 'heading']))
  elif k=='steps':
   for n,text in enumerate(b['items'],1):story.append(Paragraph(f'<b>{n}.</b> {esc(text)}',styles['body']))
  elif k=='note':
   t=Table([[Paragraph(esc(b['text']),styles['note'])]],colWidths=[CW]);t.setStyle(TableStyle([('BACKGROUND',(0,0),(-1,-1),colors.HexColor('#edf5fc')),('LEFTPADDING',(0,0),(-1,-1),12),('RIGHTPADDING',(0,0),(-1,-1),12),('TOPPADDING',(0,0),(-1,-1),9),('BOTTOMPADDING',(0,0),(-1,-1),9)]));story.extend([t,Spacer(1,10)])
  elif k=='table':
   data=[[Paragraph(esc(x),styles['thead']) for x in b['headers']]]+[[Paragraph(esc(x),styles['cell']) for x in row] for row in b['rows']]
   cols=len(b['headers']);widths=[CW*.28,CW*.72] if cols==2 else [CW*.22,CW*.29,CW*.49]
   t=Table(data,colWidths=widths,repeatRows=1,hAlign='LEFT');t.setStyle(TableStyle([('BACKGROUND',(0,0),(-1,0),colors.HexColor('#254c74')),('VALIGN',(0,0),(-1,-1),'TOP'),('LEFTPADDING',(0,0),(-1,-1),9),('RIGHTPADDING',(0,0),(-1,-1),9),('TOPPADDING',(0,0),(-1,-1),7),('BOTTOMPADDING',(0,0),(-1,-1),7),('ROWBACKGROUNDS',(0,1),(-1,-1),[colors.white,colors.HexColor('#f5f8fb')]),('LINEBELOW',(0,1),(-1,-1),.4,colors.HexColor('#dce3eb'))]));story.extend([t,Spacer(1,10)])
  elif k=='image':
   file=OUT/'manual-assets'/b['file'];iw,ih=PILImage.open(file).size;factor=min(CW/iw,b['height']/ih);im=Image(str(file),width=iw*factor,height=ih*factor);im.hAlign='CENTER';story.append(KeepTogether([im,Spacer(1,6),Paragraph(esc(b['caption']),styles['caption'])]))
doc=SimpleDocTemplate(str(OUT/'manual-do-usuario.pdf'),pagesize=A4,rightMargin=M,leftMargin=M,topMargin=48,bottomMargin=42,title='Manual de uso do Montanha Bomb System',author='Montanha Bomb System')
doc.build(story,onFirstPage=header,onLaterPages=header,canvasmaker=NumberedCanvas)
from pypdf import PdfReader
reader=PdfReader(OUT/'manual-do-usuario.pdf');print(f'Manual HTML e PDF gerados. PDF: {len(reader.pages)} páginas. Capítulos: {len(CH)}.')
