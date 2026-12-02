#!/usr/bin/env python3
"""Private XLSX -> validated Event OS draft. No network or database writes."""
import argparse, hashlib, json, os, re, sys, unicodedata, zipfile
from collections import defaultdict
from decimal import Decimal as D, ROUND_CEILING, ROUND_HALF_UP
from pathlib import Path, PurePosixPath
from xml.etree import ElementTree as ET

NS = {'m':'http://schemas.openxmlformats.org/spreadsheetml/2006/main'}
REL = '{http://schemas.openxmlformats.org/officeDocument/2006/relationships}id'
SLOTS = ('common','31-snack','31-dinner','01-breakfast','01-lunch','01-dinner','02-breakfast','02-lunch','02-dinner','03-breakfast')
MEAL_LABELS = ('Следобедно хапване','Новогодишна вечеря','Закуска','Обяд','Вечеря','Закуска','Обяд','Вечеря','Закуска')
MEAL_DATES = ('31.12','31.12','01.01','01.01','01.01','02.01','02.01','02.01','03.01')
MEAL_HEADERS = [d+' '+t for d,t in zip(MEAL_DATES,MEAL_LABELS)]
SHEETS = 'Обзор|Присъствие|Гласове|Режими|Меню|Индивидуално меню|Рецепти|Съставки|Покупки|Приноси|Бюджет|Разплащане|График|Инвентар|Решения|Ценови източници|Програма|Разход по хранене'.split('|')
UNITS = {'кг':('g',1000),'л':('ml',1000),'бр.':('piece',1),'г':('g',1),'мл':('ml',1)}

def require(ok, message):
    if not ok: raise ValueError(message)

def norm(value): return ' '.join(unicodedata.normalize('NFC',str(value)).strip().split()).casefold()
def key(*parts): return hashlib.sha256(json.dumps([norm(p) for p in parts],ensure_ascii=False).encode()).hexdigest()[:32]
def number(x):
    v = D(str(x)); require(v.is_finite() and v >= 0,'Invalid nonnegative number'); return v

def same(a,b): return abs(number(a)-number(b)) <= D('0.000001')
def quantity(x,unit, cached=False):
    require(unit in UNITS,'Unknown unit'); u,m = UNITS[unit]; v=number(x)*m
    rounded=v.to_integral_value(); require(abs(v-rounded) <= (D('0.000001') if cached else 0),'Fractional canonical quantity'); return u,int(rounded)
def plain(v):
    if isinstance(v,D): return format(v.normalize(),'f')
    if isinstance(v,list): return [plain(x) for x in v]
    if isinstance(v,dict): return {k:plain(x) for k,x in v.items()}
    return v

def read_xlsx(path):
    with zipfile.ZipFile(path) as z:
        require(sum(i.file_size for i in z.infolist()) < 50_000_000,'Workbook too large')
        def xml(p): return ET.fromstring(z.read(p))
        shared=[]
        if 'xl/sharedStrings.xml' in z.namelist():
            shared=[''.join(t.text or '' for t in s.iter('{'+NS['m']+'}t')) for s in xml('xl/sharedStrings.xml')]
        relations={r.attrib['Id']:r.attrib['Target'] for r in xml('xl/_rels/workbook.xml.rels')}
        result={}
        for sheet in xml('xl/workbook.xml').findall('m:sheets/m:sheet',NS):
            target=relations[sheet.attrib[REL]]; target=target.lstrip('/') if target.startswith('/') else 'xl/'+target
            require('..' not in PurePosixPath(target).parts,'Unsafe sheet path')
            rows=[]
            for row in xml(target).findall('m:sheetData/m:row',NS):
                values=[]
                for c in row.findall('m:c',NS):
                    idx=0
                    for ch in re.match(r'[A-Z]+',c.attrib['r']).group(): idx=idx*26+ord(ch)-64
                    v=c.find('m:v',NS); t=c.get('t','n'); raw=v.text if v is not None else None
                    require(t!='e','Excel error cell')
                    if c.find('m:f',NS) is not None: require(raw is not None,'Missing formula cache; recalculate source workbook')
                    if t=='s': val=shared[int(raw)]
                    elif t=='inlineStr': val=''.join(x.text or '' for x in c.iter('{'+NS['m']+'}t'))
                    elif t=='n' and raw is not None: val=D(raw)
                    else: val=raw
                    values.extend([None]*(idx-len(values))); values[idx-1]=val
                if any(v is not None for v in values): rows.append(values)
            result[sheet.attrib['name']]=rows
        return result

def build(w):
    require(set(w)==set(SHEETS),'Unexpected workbook sheets')
    def rows(name,head):
        require(w[name][0][:len(head)]==head,'Unexpected header: '+name)
        n=len(w[name][0]); return [r+[None]*(n-len(r)) for r in w[name][1:]]
    a=rows('Присъствие',['Участник','Семейство','Тип']+MEAL_HEADERS+['31.12 нощ','01.01 нощ','02.01 нощ','Хранения']); people={}
    for r in a:
        require(r[2] in ('Възрастен','Дете') and all(x in (0,1) for x in r[3:15]),'Invalid attendance')
        k=key(r[0]); require(k not in people,'Ambiguous member name; resolve privately')
        people[k]={'name':r[0],'family':r[1],'child':r[2]=='Дете','meals':[s for s,v in zip(SLOTS[1:],r[3:12]) if v==1],'nights':int(sum(r[12:15]))}
    meals={}
    for i,r in enumerate(rows('Меню',['Дата','Час','Хранене','Възр.','Деца','Общо']),1):
        require(i<len(SLOTS),'Too many meals'); slot=SLOTS[i]; require((r[0],r[2])==(MEAL_DATES[i-1],MEAL_LABELS[i-1]),'Meal date/title mismatch'); attending=[p for p in people.values() if slot in p['meals']]
        require(r[3]==sum(not p['child'] for p in attending) and r[4]==sum(p['child'] for p in attending) and r[5]==len(attending),'Meal count mismatch')
        require(re.fullmatch(r'(?:[01]\d|2[0-3]):[0-5]\d',str(r[1])) is not None,'Invalid meal time')
        meals[slot]={'date':r[0],'time':r[1],'title':r[2],'summary':r[6],'proposed_owner':r[7]}
    require(len(meals)==9,'Missing meals')
    cards={}; products={}; totals=defaultdict(int); lines=[]; seen=set()
    for r in rows('Рецепти',['Хранене','Ястие','Порции/грамаж']):
        require(r[0] in range(10),'Invalid recipe slot'); slot=SLOTS[int(r[0])]; k=key(slot,r[1]);require(k not in cards,'Duplicate recipe')
        cards[k]={'slot':slot,'title':r[1],'portion_note':r[2],'yield_note':r[3],'time_note':r[4],'equipment':r[5],'instructions':r[6],'allergen_note':r[7],'reviewed':False}
    for r in rows('Съставки',['Хранене','Ястие','Продукт','Ед.','Сурово количество']):
        require(r[0] in range(10),'Invalid ingredient slot'); c=key(SLOTS[int(r[0])],r[1]); require(c in cards,'Orphan ingredient')
        u,q=quantity(r[4],r[3]); p=key(r[2],u); require(q>0 and (c,p) not in seen,'Duplicate or empty ingredient');seen.add((c,p));totals[p]+=q
        lines.append({'recipe_id':c,'product_id':p,'quantity':q})
    require({x['recipe_id'] for x in lines}==set(cards),'Recipe without ingredients')
    require(set(meals)<= {x['slot'] for x in cards.values()},'Meal without recipe')
    base=D(0); categories=defaultdict(D)
    for r in rows('Покупки',['Категория','Продукт','Ед.','Нужно','Осигурено (въведи)','Опаковка']):
        u,q=quantity(r[3],r[2],cached=True); p=key(r[1],u); require(p not in products and totals.get(p)==q,'Shopping quantity mismatch')
        _,stock=quantity(r[4],r[2]); _,pack=quantity(r[5],r[2]); require(pack>0,'Invalid pack')
        require(stock==0 and number(r[12])==0 and number(r[13])==0,'Actual stock/purchases require separate authorized import')
        packs=int((D(q)/pack).to_integral_value(rounding=ROUND_CEILING)); cost=D(packs*pack)/UNITS[r[2]][1]*number(r[8])
        require(same(packs,r[6]) and same(D(packs*pack)/UNITS[r[2]][1],r[7]) and same(cost,r[9]),'Shopping formula mismatch')
        products[p]={'title':r[1],'category':r[0],'unit':u,'pack_quantity':pack,'price_eur_per_source_unit':number(r[8]),'source_unit':r[2],'purchase_window':r[10]};base+=cost;categories[r[0]]+=cost
    require(set(products)==set(totals),'Missing purchase product')
    coverage={}
    for r in rows('Индивидуално меню',['Участник']+MEAL_HEADERS):
        p=key(r[0]); require(p in people and p not in coverage and all(r[1:10]) and len(r[1:10])==9,'Invalid coverage')
        coverage[p]=dict(zip(SLOTS[1:],r[1:10]))
    require(set(coverage)==set(people),'Missing coverage')
    budget=rows('Бюджет',['Категория','Икономичен €','Базов €','Оптимален €','Премиум €']); reserve=number(budget[-1][3]);require(reserve<=1,'Invalid reserve')
    require({r[0] for r in budget[:-4]}==set(categories) and all(same(categories[r[0]],r[2]) for r in budget[:-4]),'Budget category mismatch')
    total=base*(1+reserve); require(same(total,budget[-3][3]),'Budget mismatch')
    require(all(r[6]=='Не' for r in rows('Приноси',['Семейство','Артикул','Предложено'])),'Contribution approval must be imported separately')
    votes=rows('Гласове',['Категория','Артикул','Възрастни','Деца','Общо']); require(all(number(r[2])+number(r[3])==number(r[4]) and number(r[2])<=sum(not p['child'] for p in people.values()) and number(r[3])<=sum(p['child'] for p in people.values()) for r in votes),'Invalid vote counts')
    summary={'members':len(people),'families':len({p['family'] for p in people.values()}),'adults':sum(not p['child'] for p in people.values()),'children':sum(p['child'] for p in people.values()),'meals':len(meals),'individual_meals':sum(len(p['meals']) for p in people.values()),'person_nights':sum(p['nights'] for p in people.values()),'cards':len(cards),'ingredients':len(lines),'products':len(products),'votes':sum(int(r[4]) for r in votes),'proposals':len(w['Приноси'])-1,'base_eur':base,'total_eur':total.quantize(D('.01'),rounding=ROUND_HALF_UP)}
    # Survey sheets and derived purchase totals remain evidence, not writable operational facts.
    notes={n:w[n] for n in ('График','Инвентар','Решения','Ценови източници','Програма','Приноси')}
    return plain({'schema_version':1,'status':'draft','meals':meals,'cards':cards,'ingredients':lines,'products':products,'coverage':coverage,'member_references':people,'notes':notes,'budget_policy':{'reserve_fraction':reserve,'child_weight':'0.65'},'summary':summary})

def envelope(payload):
    encoded=json.dumps(payload,ensure_ascii=False,sort_keys=True,separators=(',',':')).encode();return {'digest':hashlib.sha256(encoded).hexdigest(),'payload':payload}

def main():
    p=argparse.ArgumentParser(description=__doc__);p.add_argument('workbook',type=Path);p.add_argument('--output',type=Path,help='Private new JSON file; omit for dry-run summary');args=p.parse_args()
    result=envelope(build(read_xlsx(args.workbook)))
    if args.output:
        fd=os.open(args.output,os.O_WRONLY|os.O_CREAT|os.O_EXCL,0o600)
        with os.fdopen(fd,'w',encoding='utf-8') as f: json.dump(result,f,ensure_ascii=False,indent=2)
    print(json.dumps({'digest':result['digest'],'summary':result['payload']['summary']},ensure_ascii=False,indent=2))

if __name__=='__main__':
    try: main()
    except (ValueError,ArithmeticError,KeyError,IndexError,zipfile.BadZipFile) as e: sys.exit('Import rejected: '+str(e))
