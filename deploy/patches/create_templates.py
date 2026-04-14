from datetime import date, timedelta
from django.contrib.auth.models import User
from wger.manager.models import Routine, Day, Slot, SlotEntry
from wger.exercises.models import Exercise

admin = User.objects.get(username='admin')
today = date.today()
end_date = today + timedelta(days=365)

TEMPLATES = [
    {
        'name': 'Новичок: Full Body 3 дня',
        'description': 'Базовая программа для начинающих. 3 тренировки в неделю, все основные группы мышц.',
        'days': [
            {
                'name': 'Тренировка A',
                'order': 1,
                'exercises': [1801, 1614, 1798, 1714, 1313],  # Deadlift, Squat, Bench, Pull-up, Plank
            },
            {
                'name': 'Отдых',
                'order': 2,
                'is_rest': True,
            },
            {
                'name': 'Тренировка B',
                'order': 3,
                'exercises': [1805, 1778, 1773, 1769, 1718],  # Lunge, Row, Press, Curl, Crunch
            },
            {
                'name': 'Отдых',
                'order': 4,
                'is_rest': True,
            },
            {
                'name': 'Тренировка A',
                'order': 5,
                'exercises': [1801, 1614, 1798, 1714, 1313],
            },
            {
                'name': 'Отдых',
                'order': 6,
                'is_rest': True,
            },
            {
                'name': 'Отдых',
                'order': 7,
                'is_rest': True,
            },
        ],
    },
    {
        'name': 'Верх/Низ: 4 дня',
        'description': 'Сплит верх-низ для среднего уровня. 4 тренировки в неделю.',
        'days': [
            {
                'name': 'Верх',
                'order': 1,
                'exercises': [1798, 1778, 1773, 1769, 1729],  # Bench, Row, Press, Curl, Pushdown
            },
            {
                'name': 'Низ',
                'order': 2,
                'exercises': [1614, 1801, 1805, 1732, 1718],  # Squat, Deadlift, Lunge, Lat, Crunch
            },
            {
                'name': 'Отдых',
                'order': 3,
                'is_rest': True,
            },
            {
                'name': 'Верх',
                'order': 4,
                'exercises': [1798, 1442, 1773, 1769, 1729],  # Bench, Cable Row, Press, Curl, Pushdown
            },
            {
                'name': 'Низ',
                'order': 5,
                'exercises': [1614, 1801, 1805, 1732, 1718],
            },
            {
                'name': 'Отдых',
                'order': 6,
                'is_rest': True,
            },
            {
                'name': 'Отдых',
                'order': 7,
                'is_rest': True,
            },
        ],
    },
    {
        'name': 'Дома без оборудования',
        'description': 'Программа для дома без инвентаря. Подходит для любого уровня.',
        'days': [
            {
                'name': 'Тренировка',
                'order': 1,
                'exercises': [1500, 1718, 1313, 1102],  # Pull-up, Crunch, Plank, Lunges
            },
            {
                'name': 'Отдых',
                'order': 2,
                'is_rest': True,
            },
            {
                'name': 'Тренировка',
                'order': 3,
                'exercises': [1500, 1718, 1313, 1102],
            },
            {
                'name': 'Отдых',
                'order': 4,
                'is_rest': True,
            },
            {
                'name': 'Тренировка',
                'order': 5,
                'exercises': [1500, 1718, 1313, 1102],
            },
            {
                'name': 'Отдых',
                'order': 6,
                'is_rest': True,
            },
            {
                'name': 'Отдых',
                'order': 7,
                'is_rest': True,
            },
        ],
    },
]

for tpl in TEMPLATES:
    if Routine.objects.filter(name=tpl['name'], is_template=True).exists():
        print(f'Skipping existing: {tpl["name"]}')
        continue
    routine = Routine(
        user=admin,
        name=tpl['name'],
        description=tpl['description'],
        is_template=True,
        is_public=True,
        fit_in_week=True,
        start=today,
        end=end_date,
    )
    routine.save()
    print(f'Created routine: {routine.name} (id={routine.id})')

    for day_data in tpl['days']:
        day = Day(
            routine=routine,
            name=day_data['name'],
            order=day_data['order'],
            is_rest=day_data.get('is_rest', False),
        )
        day.save()

        if not day_data.get('is_rest') and 'exercises' in day_data:
            for i, ex_id in enumerate(day_data['exercises']):
                try:
                    ex = Exercise.objects.get(id=ex_id)
                    slot = Slot(day=day, order=i+1)
                    slot.save()
                    entry = SlotEntry(slot=slot, exercise=ex, order=1)
                    entry.save()
                except Exercise.DoesNotExist:
                    print(f'  Exercise {ex_id} not found, skipping')

print('Done! All templates created.')
