import copy, runpy, unittest
from pathlib import Path
m=runpy.run_path(str(Path(__file__).resolve().parents[1]/'scripts/import-event-plan.py'))
build=m['build']; envelope=m['envelope']; D=m['D']

def fixture():
    w={s:[['unused']] for s in m['SHEETS']}
    dates=m['MEAL_DATES']; labels=m['MEAL_LABELS']; headers=m['MEAL_HEADERS']
    w['Присъствие']=[['Участник','Семейство','Тип']+headers+['31.12 нощ','01.01 нощ','02.01 нощ','Хранения'],['Fixture adult','Fixture family','Възрастен']+[1]*12+[9]]
    w['Меню']=[['Дата','Час','Хранене','Възр.','Деца','Общо','Ястия','Предложен отговорник']]+[[d,'12:00',l,1,0,1,'Test dish',''] for d,l in zip(dates,labels)]
    w['Индивидуално меню']=[['Участник']+headers,['Fixture adult']+['Test dish']*9]
    w['Рецепти']=[['Хранене','Ястие','Порции/грамаж','Добив','Време','Оборудване','Начин','Алергени']]+[[i,'Test dish','1','100 g','10 min','pot','Cook','Check'] for i in range(1,10)]
    w['Съставки']=[['Хранене','Ястие','Продукт','Ед.','Сурово количество']]+[[i,'Test dish','Test product','кг',D('.1')] for i in range(1,10)]
    w['Покупки']=[['Категория','Продукт','Ед.','Нужно','Осигурено (въведи)','Опаковка','Пакети','Купувано','Цена','Общо','Кога','За кои','Купено','Разход','Статус'],['Test category','Test product','кг',D('.9'),0,D('.5'),2,1,2,2,'Later','Test dish',0,0,'Draft']]
    w['Бюджет']=[['Категория','Икономичен €','Базов €','Оптимален €','Премиум €'],['Test category',2,2,2,2],['Резерв',D('.2'),D('.2'),D('.2'),D('.2')],['ОБЩО',D('2.2'),D('2.2'),D('2.2'),D('2.2')],['Коефициенти',1,1,1,1],['Резерв %',D('.1'),D('.1'),D('.1'),D('.1')]]
    w['Приноси']=[['Семейство','Артикул','Предложено','Ед.','Планирано','За уточнение','Приет?']]
    w['Гласове']=[['Категория','Артикул','Възрастни','Деца','Общо'],['Test category','Test dish',1,0,1]]
    return w

class ImportTests(unittest.TestCase):
    def test_totals_and_identity(self):
        x=envelope(build(fixture())); y=envelope(build(fixture())); self.assertEqual(x,y); self.assertEqual(x['payload']['summary']['total_eur'],'2.2'); self.assertEqual(len(x['payload']['cards']),9)
    def reject(self,sheet,row,col,value):
        w=fixture(); w[sheet][row][col]=value
        with self.assertRaises(ValueError): build(w)
    def test_unit(self): self.reject('Съставки',1,3,'unknown')
    def test_negative(self): self.reject('Съставки',1,4,-1)
    def test_orphan(self): self.reject('Съставки',1,1,'missing')
    def test_shopping_mismatch(self): self.reject('Покупки',1,3,D('.8'))
    def test_pack_mismatch(self): self.reject('Покупки',1,6,3)
    def test_budget_mismatch(self): self.reject('Бюджет',3,3,3)
    def test_actual_purchase(self): self.reject('Покупки',1,12,1)
    def test_coverage(self): self.reject('Индивидуално меню',1,1,'')
    def test_wrong_meal(self): self.reject('Меню',1,2,'Other')
    def test_duplicate(self):
        w=fixture(); w['Съставки'].append(copy.deepcopy(w['Съставки'][1]));
        with self.assertRaises(ValueError): build(w)
    def test_cache_noise(self): self.assertEqual(m['quantity'](D('1.0000000000000001'),'кг',cached=True),('g',1000))
    def test_invalid_fraction(self):
        with self.assertRaises(ValueError): m['quantity'](D('.0005'),'кг')

if __name__=='__main__': unittest.main()
