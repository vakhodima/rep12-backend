"""
Data fix applied 2026-04-14:
Russified all muscles (16), categories (8), and equipment (11) names.

Run: docker exec deploy-web-1 python3 manage.py shell < this_file.py
"""
from wger.exercises.models import Muscle, ExerciseCategory, Equipment

muscle_ru = {
    1: "Бицепс", 2: "Передняя дельта", 3: "Передняя зубчатая",
    4: "Грудные", 5: "Трицепс", 6: "Пресс", 7: "Икроножная",
    8: "Ягодичные", 9: "Трапеция", 10: "Квадрицепс",
    11: "Бицепс бедра", 12: "Широчайшая", 13: "Плечевая",
    14: "Косые мышцы", 15: "Камбаловидная", 16: "Поясница",
}
for mid, name in muscle_ru.items():
    Muscle.objects.filter(id=mid).update(name=name)

cat_ru = {
    8: "Руки", 9: "Ноги", 10: "Пресс", 11: "Грудь",
    12: "Спина", 13: "Плечи", 14: "Икры", 15: "Кардио",
}
for cid, name in cat_ru.items():
    ExerciseCategory.objects.filter(id=cid).update(name=name)

equip_ru = {
    1: "Штанга", 2: "EZ-гриф", 3: "Гантель", 4: "Коврик",
    5: "Фитбол", 6: "Турник", 7: "Без снаряжения",
    8: "Скамья", 9: "Наклонная скамья", 10: "Гиря", 11: "Эспандер",
}
for eid, name in equip_ru.items():
    Equipment.objects.filter(id=eid).update(name=name)

print("Russified: 16 muscles, 8 categories, 11 equipment")
