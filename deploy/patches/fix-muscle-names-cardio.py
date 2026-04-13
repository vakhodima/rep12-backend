"""
Data fix applied 2026-04-13:
1. Filled empty name_en for 5 muscles:
   ID=3:  Serratus anterior -> "Serratus Anterior"
   ID=9:  Trapezius -> "Traps"
   ID=13: Brachialis -> "Brachialis"
   ID=14: Obliquus externus abdominis -> "Obliques"
   ID=15: Soleus -> "Soleus"

2. Added cardio note to 7 exercises without muscles (all category=Cardio):
   IDs: 319, 527, 530, 624, 961, 1546, 1549
   Note: "Кардио-упражнение — мышечные группы не выделяются на диаграмме."

Run with: docker exec deploy-web-1 python3 manage.py shell < this_file.py
"""
from wger.exercises.models import Muscle, Translation

# 1. Fix muscle names
updates = {3: "Serratus Anterior", 9: "Traps", 13: "Brachialis", 14: "Obliques", 15: "Soleus"}
for mid, name_en in updates.items():
    m = Muscle.objects.get(id=mid)
    m.name_en = name_en
    m.save()
    print(f"Muscle {mid}: name_en = {name_en}")

# 2. Add cardio note
cardio_ids = [319, 527, 530, 624, 961, 1546, 1549]
note = "<p><em>Кардио-упражнение — мышечные группы не выделяются на диаграмме.</em></p>"
for eid in cardio_ids:
    t = Translation.objects.filter(exercise_id=eid, language_id=2).first()
    if t and "Кардио-упражнение" not in t.description:
        t.description = t.description.rstrip() + note
        t.save()
        print(f"Exercise {eid}: added cardio note")
