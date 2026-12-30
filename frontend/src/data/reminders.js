export const REMINDER_CATEGORIES = {
  quran: 'قرآن كريم',
  hadith: 'هدي نبوي',
  companions: 'سير الصحابة',
  scholars: 'أعلام الأمة',
}

export const REMINDERS = [
  {
    id: 'quran-taha-114',
    category: REMINDER_CATEGORIES.quran,
    text: 'وَقُل رَّبِّ زِدْنِي عِلْمًا',
    source: 'سورة طه: 114',
  },
  {
    id: 'quran-alaq-1',
    category: REMINDER_CATEGORIES.quran,
    text: 'اقْرَأْ بِاسْمِ رَبِّكَ الَّذِي خَلَقَ',
    source: 'سورة العلق: 1',
  },
  {
    id: 'quran-mujadila-11',
    category: REMINDER_CATEGORIES.quran,
    text: 'يَرْفَعِ اللَّهُ الَّذِينَ آمَنُوا مِنْكُمْ وَالَّذِينَ أُوتُوا الْعِلْمَ دَرَجَاتٍ',
    source: 'سورة المجادلة: 11',
  },
  {
    id: 'quran-zumar-9',
    category: REMINDER_CATEGORIES.quran,
    text: 'قُلْ هَلْ يَسْتَوِي الَّذِينَ يَعْلَمُونَ وَالَّذِينَ لَا يَعْلَمُونَ',
    source: 'سورة الزمر: 9',
  },
  {
    id: 'hadith-muslim-2699',
    category: REMINDER_CATEGORIES.hadith,
    text: 'مَنْ سَلَكَ طَرِيقًا يَلْتَمِسُ فِيهِ عِلْمًا سَهَّلَ اللَّهُ لَهُ بِهِ طَرِيقًا إِلَى الْجَنَّةِ',
    source: 'رواه مسلم (2699)',
  },
  {
    id: 'hadith-bukhari-muslim',
    category: REMINDER_CATEGORIES.hadith,
    text: 'مَنْ يُرِدِ اللَّهُ بِهِ خَيْرًا يُفَقِّهْهُ فِي الدِّينِ',
    source: 'متفق عليه (البخاري 71، مسلم 1037)',
  },
  {
    id: 'hadith-bukhari-5027',
    category: REMINDER_CATEGORIES.hadith,
    text: 'خَيْرُكُمْ مَنْ تَعَلَّمَ الْقُرْآنَ وَعَلَّمَهُ',
    source: 'رواه البخاري (5027)',
  },
  {
    id: 'hadith-muslim-2664',
    category: REMINDER_CATEGORIES.hadith,
    text: 'احْرِصْ عَلَى مَا يَنْفَعُكَ، وَاسْتَعِنْ بِاللَّهِ وَلَا تَعْجَزْ',
    source: 'رواه مسلم (2664)',
  },
  {
    id: 'companion-umar',
    category: REMINDER_CATEGORIES.companions,
    text: 'تَفَقَّهُوا قَبْلَ أَنْ تُسَوَّدُوا',
    source: 'عمر بن الخطاب رضي الله عنه — المصنف لابن أبي شيبة',
  },
  {
    id: 'companion-ibn-masud',
    category: REMINDER_CATEGORIES.companions,
    text: 'إِنَّ الرَّجُلَ لَا يُولَدُ عَالِمًا، وَإِنَّمَا الْعِلْمُ بِالتَّعَلُّمِ',
    source: 'عبد الله بن مسعود رضي الله عنه — المصنف لابن أبي شيبة',
  },
  {
    id: 'companion-ibn-abbas',
    category: REMINDER_CATEGORIES.companions,
    text: 'تَذَاكَرُ الْعِلْمِ بَعْضَ لَيْلَةٍ أَحَبُّ إِلَيَّ مِنْ إِحْيَائِهَا',
    source: 'عبد الله بن عباس رضي الله عنهما — مصنف عبد الرزاق',
  },
  {
    id: 'companion-ali',
    category: REMINDER_CATEGORIES.companions,
    text: 'كَفَى بِالْعِلْمِ شَرَفًا أَنْ يَدَّعِيَهُ مَنْ لَا يُحْسِنُهُ، وَيَفْرَحَ بِهِ إِذَا نُسِبَ إِلَيْهِ',
    source: 'علي بن أبي طالب رضي الله عنه — تذكرة السامع لابن جماعة',
  },
  {
    id: 'scholar-shafii',
    category: REMINDER_CATEGORIES.scholars,
    text: 'طَلَبُ الْعِلْمِ أَفْضَلُ مِنْ صَلَاةِ النَّافِلَةِ',
    source: 'الإمام الشافعي — آداب الشافعي لابن أبي حاتم',
  },
  {
    id: 'scholar-sufyan-uyaynah',
    category: REMINDER_CATEGORIES.scholars,
    text: 'أَرْفَعُ النَّاسِ مَنْزِلَةً مَنْ كَانَ بَيْنَ اللَّهِ وَبَيْنَ عِبَادِهِ، وَهُمُ الْأَنْبِيَاءُ وَالْعُلَمَاءُ',
    source: 'سفيان بن عيينة — صفة الصفوة لابن الجوزي',
  },
  {
    id: 'scholar-zarnuji',
    category: REMINDER_CATEGORIES.scholars,
    text: 'اعْلَمْ أَنَّ طَالِبَ الْعِلْمِ لَا يَنَالُ الْعِلْمَ وَلَا يَنْتَفِعُ بِهِ إِلَّا بِتَعْظِيمِ الْعِلْمِ وَأَهْلِهِ، وَتَعْظِيمِ الْأُسْتَاذِ وَتَوْقِيرِهِ',
    source: 'الزرنوجي — تعليم المتعلم',
  },
  {
    id: 'scholar-sahl-tustari',
    category: REMINDER_CATEGORIES.scholars,
    text: 'مَنْ أَرَادَ أَنْ يَنْظُرَ إِلَى مَجَالِسِ الْأَنْبِيَاءِ فَلْيَنْظُرْ إِلَى مَجَالِسِ الْعُلَمَاءِ',
    source: 'سهل بن عبد الله التستري — صفة الصفوة لابن الجوزي',
  },
]
