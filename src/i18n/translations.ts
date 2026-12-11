import type { LanguageCode, PresetId } from '../types/ourtube';

export interface Dictionary {
  appName: string;
  nav: {
    home: string;
    queue: string;
    library: string;
    transcripts: string;
    settings: string;
  };
  sidebar: {
    themeDark: string;
    themeLight: string;
    langSwitch: string;
    engineReady: string;
    engineUpdating: string;
    developedBy: string;
  };
  home: {
    heroTitle: string;
    heroSubtitle: string;
    urlLabel: string;
    urlPlaceholder: string;
    pasteBtn: string;
    analyzeBtn: string;
    analyzingBtn: string;
    advancedToggle: string;
    containerLabel: string;
    audioFormatLabel: string;
    subtitleLabel: string;
    cookiesLabel: string;
    templateLabel: string;
    flacNote: string;
    quickTryLabel: string;
    quickYoutube: string;
    quickSpotify: string;
    quickTranscript: string;
    clipboardBadge: string;
    clipboardMessage: string;
    clipboardAccept: string;
    clipboardDismiss: string;
    recentHeading: string;
    viewAllLibrary: string;
    completedBadge: string;
    openTranscript: string;
    openFolder: string;
  };
  presets: Record<PresetId, string>;
  providers: {
    youtube: string;
    spotify: string;
    generic: string;
  };
  preview: {
    back: string;
    playlistTag: string;
    singleTag: string;
    downloadCount: string;
    modeVideo: string;
    modeAudio: string;
    modeTranscript: string;
    subArabic: string;
    subEnglish: string;
    subNone: string;
    aiTranscript: string;
    selectedCount: string;
    estimatedSize: string;
    skippedCount: string;
    selectAll: string;
    selectNone: string;
    filterPlaceholder: string;
    selectedBadge: string;
    willSkipBadge: string;
    skippedReportTitle: string;
    skippedReportDesc: string;
    perItemQuality: string;
    defaultQuality: string;
    namingPreview: string;
  };
  spotify: {
    title: string;
    subtitle: string;
    downloadTracks: string;
    disclosureNote: string;
    filterAll: string;
    filterReview: string;
    filterConfirmed: string;
    confidenceLabel: string;
    swapBtn: string;
    explanationFooter: string;
    swapModalTitle: string;
    swapModalDesc: string;
    customYoutubeLabel: string;
    customYoutubePlaceholder: string;
    applyCustomUrl: string;
    close: string;
  };
  queue: {
    title: string;
    activeSummary: string;
    pauseAll: string;
    resumeAll: string;
    clearCompleted: string;
    filterAll: string;
    filterActive: string;
    filterCompleted: string;
    filterFailed: string;
    pause: string;
    resume: string;
    cancel: string;
    retry: string;
    openFile: string;
    openTranscript: string;
    fixCookies: string;
    waiting: string;
    paused: string;
    completed: string;
    cancelled: string;
    retryAttempt: string;
    emptyTitle: string;
    emptyDesc: string;
  };
  library: {
    title: string;
    subtitle: string;
    searchPlaceholder: string;
    filterAll: string;
    filterVideo: string;
    filterAudio: string;
    filterPlaylist: string;
    filterTranscript: string;
    sortNewest: string;
    sortTitle: string;
    openFile: string;
    openFolder: string;
    viewTranscript: string;
    copyUrl: string;
    remove: string;
    emptyTitle: string;
    emptyDesc: string;
  };
  transcript: {
    copyForAi: string;
    copiedForAi: string;
    exportBtn: string;
    transcribeWhisperBtn: string;
    sourcePrefix: string;
    formats: {
      txt: string;
      timestamps: string;
      srt: string;
      markdown: string;
      json: string;
    };
    promptLabel: string;
    promptDefault: string;
    promptChips: {
      summarize: string;
      bullets: string;
      study: string;
      translate: string;
    };
    statsWords: string;
    statsTokens: string;
    chunkToggle: string;
    chunkCopy: string;
    chunkPart: string;
    whisperDialogTitle: string;
    whisperDialogBody: string;
    whisperModelLabel: string;
    whisperLangLabel: string;
    whisperContinue: string;
    whisperCancel: string;
    whisperRunning: string;
    fallbackBadge: {
      manual_subtitles: string;
      auto_cleaned: string;
      whisper: string;
    };
  };
  settings: {
    title: string;
    defaultPresetTitle: string;
    defaultPresetDesc: string;
    templateTitle: string;
    templateDesc: string;
    templatePreview: string;
    folderTitle: string;
    folderDesc: string;
    browseBtn: string;
    cookiesTitle: string;
    cookiesDesc: string;
    whisperTitle: string;
    whisperDesc: string;
    whisperLangTitle: string;
    whisperLangDesc: string;
    skipArabicAutoTitle: string;
    skipArabicAutoDesc: string;
    ytdlpTitle: string;
    ytdlpDesc: string;
    updateNow: string;
    updating: string;
    redownloadBtn: string;
    parallelTitle: string;
    parallelDesc: string;
    clipboardTitle: string;
    clipboardDesc: string;
    appearanceTitle: string;
    appearanceDesc: string;
    themeDark: string;
    themeLight: string;
    themeSystem: string;
    aboutBtn: string;
    onboardingBtn: string;
    aboutTitle: string;
    aboutDesc: string;
    developedByTitle: string;
    developedByDesc: string;
    licensesHeading: string;
  };
  onboarding: {
    title: string;
    stepOf: string;
    step1Title: string;
    step1Desc: string;
    step2Title: string;
    step2Desc: string;
    step2Downloading: string;
    step2Ready: string;
    step3Title: string;
    step3Desc: string;
    step3SpotifyNote: string;
    step3DrmNote: string;
    acknowledgeLabel: string;
    nextBtn: string;
    backBtn: string;
    finishBtn: string;
  };
  toasts: {
    notificationsRegion: string;
    close: string;
    urlRequired: string;
    queuedAdded: string;
    copiedClipboard: string;
    ytdlpUpdated: string;
    ytdlpRedownloaded: string;
    whisperDone: string;
    folderUpdated: string;
    openedFile: string;
    openedFolder: string;
    exportedTranscript: string;
  };
}

export const translations: Record<LanguageCode, Dictionary> = {
  ar: {
    appName: 'OurTube',
    nav: {
      home: 'الرئيسية',
      queue: 'التنزيلات',
      library: 'المكتبة',
      transcripts: 'النصوص',
      settings: 'الإعدادات',
    },
    sidebar: {
      themeDark: 'داكن',
      themeLight: 'فاتح',
      langSwitch: 'EN',
      engineReady: 'yt-dlp جاهز',
      engineUpdating: 'جارٍ التحديث...',
      developedBy: 'تطوير Youssif Ebrahim',
    },
    home: {
      heroTitle: 'الصق الرابط وخلّصنا',
      heroSubtitle: 'يوتيوب، سبوتيفاي، أو أي رابط مدعوم، ويتعرف عليه التطبيق تلقائيًا.',
      urlLabel: 'رابط الفيديو أو قائمة التشغيل أو سبوتيفاي',
      urlPlaceholder: 'https://youtube.com/playlist?list=...',
      pasteBtn: 'لصق',
      analyzeBtn: 'تحليل الرابط',
      analyzingBtn: 'جارٍ التحليل...',
      advancedToggle: 'خيارات متقدمة',
      containerLabel: 'الحاوية (فيديو)',
      audioFormatLabel: 'صيغة الصوت',
      subtitleLabel: 'الترجمة',
      cookiesLabel: 'Cookies من المتصفح',
      templateLabel: 'قالب تسمية الملفات',
      flacNote: 'ملاحظة: التحويل إلى FLAC لا يرفع جودة المصدر الأصلي.',
      quickTryLabel: 'جرّب سريعًا:',
      quickYoutube: 'قائمة تشغيل Rust (24 فيديو)',
      quickSpotify: 'قائمة سبوتيفاي Road Trip',
      quickTranscript: 'محاضرة الذكاء الاصطناعي',
      clipboardBadge: 'تم نسخ رابط',
      clipboardMessage: 'لقينا رابط سبوتيفاي في الحافظة. تنزّله؟',
      clipboardAccept: 'نعم',
      clipboardDismiss: 'تجاهل',
      recentHeading: 'آخر التنزيلات',
      viewAllLibrary: 'عرض المكتبة كاملة',
      completedBadge: 'اكتمل',
      openTranscript: 'فتح النص',
      openFolder: 'فتح المجلد',
    },
    presets: {
      best: 'أفضل جودة',
      mobile_720: 'موبايل 720p',
      mp3_320: 'صوت MP3 320',
      flac: 'صوت FLAC',
      transcript_only: 'نص فقط',
    },
    providers: {
      youtube: 'YouTube',
      spotify: 'Spotify',
      generic: 'رابط عام',
    },
    preview: {
      back: 'رجوع',
      playlistTag: 'قائمة تشغيل',
      singleTag: 'مقطع واحد',
      downloadCount: 'تنزيل {count} عنصر',
      modeVideo: 'فيديو',
      modeAudio: 'صوت',
      modeTranscript: 'نص فقط',
      subArabic: 'ترجمة عربية',
      subEnglish: 'ترجمة إنجليزية',
      subNone: 'بدون ترجمة',
      aiTranscript: 'نص للـ AI',
      selectedCount: 'محدد: {selected} من {total}',
      estimatedSize: 'الحجم التقديري: {size}',
      skippedCount: 'تخطي: {skipped} محذوف',
      selectAll: 'تحديد الكل',
      selectNone: 'إلغاء الكل',
      filterPlaceholder: 'تصفية العناصر...',
      selectedBadge: 'محدد',
      willSkipBadge: 'سيتخطى',
      skippedReportTitle: 'تقرير العناصر المتخطاة',
      skippedReportDesc: 'هذه العناصر محذوفة أو خاصة أو محجوبة جغرافيًا وسيتم تخطيها تلقائيًا عند التنزيل.',
      perItemQuality: 'جودة مخصصة',
      defaultQuality: 'الافتراضي ({q})',
      namingPreview: 'نموذج التسمية: {example}',
    },
    spotify: {
      title: 'مراجعة المطابقة',
      subtitle: 'قائمة {name} · {total} أغنية · {confirmed} مطابقة مؤكدة · {review} تحتاج مراجعة',
      downloadTracks: 'تنزيل {count} أغنية',
      disclosureNote:
        'يتم جلب الصوت من YouTube Music وكتابة بيانات الألبوم والغلاف (ID3) من Spotify. جودة الصوت تعادل مصدر YouTube وليس Spotify الأصلي.',
      filterAll: 'الكل',
      filterReview: 'تحتاج مراجعة',
      filterConfirmed: 'مؤكدة',
      confidenceLabel: 'مطابقة {pct}%',
      swapBtn: 'تبديل',
      explanationFooter:
        'المطابقة بتتحسب من العنوان والفنان والمدة (±3 ثوانٍ). الأغاني ذات الثقة المنخفضة بتظهر هنا قبل التنزيل، والـ metadata بتيجي من سبوتيفاي.',
      swapModalTitle: 'تبديل نتيجة المطابقة',
      swapModalDesc: 'اختر نتيجة أنسب من YouTube Music أو الصق رابط يوتيوب مباشر للأغنية.',
      customYoutubeLabel: 'رابط YouTube مخصص',
      customYoutubePlaceholder: 'https://www.youtube.com/watch?v=...',
      applyCustomUrl: 'اعتماد الرابط',
      close: 'إغلاق',
    },
    queue: {
      title: 'التنزيلات',
      activeSummary: '{active} نشطة · {queued} في الانتظار',
      pauseAll: 'إيقاف الكل',
      resumeAll: 'استئناف الكل',
      clearCompleted: 'مسح المكتمل',
      filterAll: 'الكل',
      filterActive: 'نشطة',
      filterCompleted: 'مكتملة',
      filterFailed: 'فشلت',
      pause: 'إيقاف',
      resume: 'استئناف',
      cancel: 'إلغاء',
      retry: 'إعادة المحاولة',
      openFile: 'فتح الملف',
      openTranscript: 'فتح النص',
      fixCookies: 'ضبط Cookies',
      waiting: 'في الانتظار',
      paused: 'متوقف مؤقتًا',
      completed: 'اكتمل',
      cancelled: 'ملغي',
      retryAttempt: 'محاولة {n}/{max}',
      emptyTitle: 'الطابور فاضي حاليًا',
      emptyDesc: 'الصق أي رابط من الصفحة الرئيسية لإضافته إلى طابور التنزيل.',
    },
    library: {
      title: 'المكتبة',
      subtitle: 'سجل التنزيلات المكتملة والنصوص المحفوظة',
      searchPlaceholder: 'ابحث بالعنوان أو القناة أو الصيغة...',
      filterAll: 'الكل',
      filterVideo: 'فيديو',
      filterAudio: 'صوت',
      filterPlaylist: 'قوائم',
      filterTranscript: 'نصوص',
      sortNewest: 'الأحدث أولًا',
      sortTitle: 'أبجديًا',
      openFile: 'فتح الملف',
      openFolder: 'فتح المجلد',
      viewTranscript: 'عرض النص',
      copyUrl: 'نسخ الرابط',
      remove: 'حذف من السجل',
      emptyTitle: 'لا توجد نتائج مطابقة',
      emptyDesc: 'جرّب تعديل كلمات البحث أو الفلتر، أو نزّل محتوى جديدًا.',
    },
    transcript: {
      copyForAi: 'نسخ للـ AI',
      copiedForAi: 'تم النسخ للـ AI',
      exportBtn: 'تصدير ملف',
      transcribeWhisperBtn: 'تفريغ بـ Whisper',
      sourcePrefix: 'المصدر:',
      formats: {
        txt: 'TXT',
        timestamps: 'مع توقيت',
        srt: 'SRT',
        markdown: 'Markdown',
        json: 'JSON',
      },
      promptLabel: 'Prompt',
      promptDefault: 'لخّص النص التالي في نقاط رئيسية مع ذكر أهم الأفكار.',
      promptChips: {
        summarize: 'تلخيص سريع',
        bullets: 'نقاط رئيسية',
        study: 'ملاحظات مذاكرة',
        translate: 'ترجمة احترافية',
      },
      statsWords: '{count} كلمة',
      statsTokens: '~{count} توكن',
      chunkToggle: 'تقسيم للفيديوهات الطويلة',
      chunkCopy: 'نسخ الجزء {index}',
      chunkPart: 'الجزء {index} من {total}',
      whisperDialogTitle: 'تفريغ الصوت محليًا عبر Whisper',
      whisperDialogBody:
        'لم يتم العثور على ترجمة لهذا الفيديو. سيستغرق التفريغ المحلي حوالي {mins} دقائق باستخدام موديل {model}. هل تريد المتابعة؟',
      whisperModelLabel: 'موديل Whisper',
      whisperLangLabel: 'لغة الكلام',
      whisperContinue: 'بدء التفريغ',
      whisperCancel: 'إلغاء',
      whisperRunning: 'جارٍ التفريغ المحلي...',
      fallbackBadge: {
        manual_subtitles: 'ترجمة يدوية',
        auto_cleaned: 'ترجمة تلقائية منظّفة',
        whisper: 'Whisper محلي',
      },
    },
    settings: {
      title: 'الإعدادات',
      defaultPresetTitle: 'الجودة الافتراضية',
      defaultPresetDesc: 'تتطبق لما تختار Preset من الرئيسية',
      templateTitle: 'قالب تسمية الملفات',
      templateDesc: 'متغيرات: {artist} و {title} و {index} و {channel}',
      templatePreview: 'معاينة:',
      folderTitle: 'فولدر الحفظ',
      folderDesc: 'مسار التنزيل الافتراضي',
      browseBtn: 'تغيير',
      cookiesTitle: 'Cookies من المتصفح',
      cookiesDesc: 'لتنزيل المحتوى المقيّد بحسابك أو العمر',
      whisperTitle: 'موديل النصوص (Whisper)',
      whisperDesc: 'عربي + إنجليزي · يتنزل عند الحاجة',
      whisperLangTitle: 'لغة Whisper الافتراضية',
      whisperLangDesc: 'تحديد يدوي مفيد عند خلط العربية والإنجليزية',
      skipArabicAutoTitle: 'تخطي الترجمة التلقائية العربية الضعيفة',
      skipArabicAutoDesc: 'الانتقال مباشرة إلى Whisper عند غياب الترجمة اليدوية العربية',
      ytdlpTitle: 'محرك yt-dlp',
      ytdlpDesc: 'الإصدار {ver} · تحديث تلقائي في AppData',
      updateNow: 'تحديث الآن',
      updating: 'جارٍ التحديث...',
      redownloadBtn: 'إعادة تنزيل yt-dlp',
      parallelTitle: 'التنزيلات المتوازية',
      parallelDesc: 'الحد الأقصى للملفات النشطة في نفس الوقت',
      clipboardTitle: 'مراقب الحافظة',
      clipboardDesc: 'اقتراح تنزيل الروابط المنسوخة تلقائيًا',
      appearanceTitle: 'اللغة والمظهر',
      appearanceDesc: 'واجهة عربية RTL / إنجليزية LTR ومظهر داكن أو فاتح',
      themeDark: 'داكن',
      themeLight: 'فاتح',
      themeSystem: 'النظام',
      aboutBtn: 'حول التطبيق والتراخيص',
      onboardingBtn: 'إعادة معالج البدء',
      aboutTitle: 'حول OurTube والتراخيص',
      aboutDesc:
        'تطبيق مفتوح المصدر بترخيص MIT من تطوير Youssif Ebrahim لتنزيل الوسائط واستخراج النصوص الجاهزة للذكاء الاصطناعي. يتحمل المستخدم مسؤولية احترام حقوق النشر وشروط المنصات.',
      developedByTitle: 'المطوّر',
      developedByDesc: 'Youssif Ebrahim · ترخيص MIT مفتوح المصدر',
      licensesHeading: 'الأدوات والمكونات المدمجة',
    },
    onboarding: {
      title: 'مرحبًا بك في OurTube',
      stepOf: 'الخطوة {step} من 3',
      step1Title: 'اختر اللغة والمظهر',
      step1Desc: 'يمكنك تغيير هذه الإعدادات في أي وقت من صفحة الإعدادات.',
      step2Title: 'تجهيز المحرك ومجلد الحفظ',
      step2Desc: 'يتم تنزيل yt-dlp داخل مجلد بيانات التطبيق لضمان التحديث التلقائي.',
      step2Downloading: 'جارٍ تنزيل وتهيئة yt-dlp...',
      step2Ready: 'المحركات جاهزة (yt-dlp + ffmpeg)',
      step3Title: 'تنبيه الاستخدام والمسؤولية',
      step3Desc:
        'أنت وحدك المسؤول عن احترام حقوق الملكية الفكرية وشروط استخدام المنصات التي تنزّل منها.',
      step3SpotifyNote:
        'الروابط من Spotify لا تُحمّل منه مباشرة (بسبب DRM)، بل تُطابَق مع YouTube Music مع حفظ بيانات Spotify.',
      step3DrmNote: 'المنصات المحمية بـ DRM مثل Netflix و Shahid و Disney+ خارج نطاق التطبيق.',
      acknowledgeLabel: 'فهمت وأوافق على المتابعة',
      nextBtn: 'التالي',
      backBtn: 'السابق',
      finishBtn: 'ابدأ الاستخدام',
    },
    toasts: {
      notificationsRegion: 'الإشعارات',
      close: 'إغلاق الإشعار',
      urlRequired: 'الصق رابطًا صالحًا أولًا.',
      queuedAdded: 'تمت إضافة {count} عنصر إلى التنزيلات.',
      copiedClipboard: 'تم النسخ إلى الحافظة.',
      ytdlpUpdated: 'تم تحديث yt-dlp إلى أحدث إصدار.',
      ytdlpRedownloaded: 'تمت إعادة تنزيل yt-dlp بنجاح.',
      whisperDone: 'اكتمل تفريغ النص عبر Whisper.',
      folderUpdated: 'تم تحديث مجلد الحفظ.',
      openedFile: 'تم فتح الملف: {name}',
      openedFolder: 'تم فتح المجلد: {path}',
      exportedTranscript: 'تم تصدير ملف النص بنجاح.',
    },
  },
  en: {
    appName: 'OurTube',
    nav: {
      home: 'Home',
      queue: 'Downloads',
      library: 'Library',
      transcripts: 'Transcripts',
      settings: 'Settings',
    },
    sidebar: {
      themeDark: 'Dark',
      themeLight: 'Light',
      langSwitch: 'عربي',
      engineReady: 'yt-dlp ready',
      engineUpdating: 'Updating...',
      developedBy: 'Developed by Youssif Ebrahim',
    },
    home: {
      heroTitle: 'Paste a link and go',
      heroSubtitle: 'YouTube, Spotify, or any supported URL — detected automatically.',
      urlLabel: 'Video, playlist, or Spotify URL',
      urlPlaceholder: 'https://youtube.com/playlist?list=...',
      pasteBtn: 'Paste',
      analyzeBtn: 'Analyze Link',
      analyzingBtn: 'Analyzing...',
      advancedToggle: 'Advanced options',
      containerLabel: 'Video container',
      audioFormatLabel: 'Audio format',
      subtitleLabel: 'Subtitles',
      cookiesLabel: 'Browser cookies',
      templateLabel: 'Filename template',
      flacNote: 'Note: converting lossy streams to FLAC does not improve source audio quality.',
      quickTryLabel: 'Quick test:',
      quickYoutube: 'Rust Course Playlist (24)',
      quickSpotify: 'Spotify Road Trip',
      quickTranscript: 'AI Lecture Transcript',
      clipboardBadge: 'Link detected',
      clipboardMessage: 'Found a Spotify link in your clipboard. Import it?',
      clipboardAccept: 'Yes',
      clipboardDismiss: 'Dismiss',
      recentHeading: 'Recent Downloads',
      viewAllLibrary: 'View full library',
      completedBadge: 'Done',
      openTranscript: 'Open transcript',
      openFolder: 'Open folder',
    },
    presets: {
      best: 'Best quality',
      mobile_720: 'Mobile 720p',
      mp3_320: 'Audio MP3 320',
      flac: 'Audio FLAC',
      transcript_only: 'Transcript only',
    },
    providers: {
      youtube: 'YouTube',
      spotify: 'Spotify',
      generic: 'Generic URL',
    },
    preview: {
      back: 'Back',
      playlistTag: 'Playlist',
      singleTag: 'Single item',
      downloadCount: 'Download {count} items',
      modeVideo: 'Video',
      modeAudio: 'Audio',
      modeTranscript: 'Transcript',
      subArabic: 'Arabic subs',
      subEnglish: 'English subs',
      subNone: 'No subtitles',
      aiTranscript: 'AI Transcript',
      selectedCount: 'Selected: {selected} of {total}',
      estimatedSize: 'Estimated size: {size}',
      skippedCount: 'Skipped: {skipped} unavailable',
      selectAll: 'Select all',
      selectNone: 'Select none',
      filterPlaceholder: 'Filter items...',
      selectedBadge: 'Selected',
      willSkipBadge: 'Will skip',
      skippedReportTitle: 'Skipped Items Report',
      skippedReportDesc:
        'Deleted, private, or geo-blocked items are automatically excluded from the download queue.',
      perItemQuality: 'Per-item quality',
      defaultQuality: 'Default ({q})',
      namingPreview: 'Output preview: {example}',
    },
    spotify: {
      title: 'Match Review',
      subtitle: '{name} · {total} tracks · {confirmed} high confidence · {review} need review',
      downloadTracks: 'Download {count} tracks',
      disclosureNote:
        'Audio is sourced from YouTube Music while ID3 tags & cover art come from Spotify metadata. Audio quality reflects YouTube, not Spotify lossless/original.',
      filterAll: 'All',
      filterReview: 'Needs review',
      filterConfirmed: 'Confirmed',
      confidenceLabel: '{pct}% match',
      swapBtn: 'Swap',
      explanationFooter:
        'Confidence scores combine title, artist, and duration (±3 s). Weak matches surface here before downloading, and ID3 metadata comes from Spotify.',
      swapModalTitle: 'Swap YouTube Match',
      swapModalDesc: 'Choose a better YouTube Music result or paste a direct YouTube URL.',
      customYoutubeLabel: 'Custom YouTube URL',
      customYoutubePlaceholder: 'https://www.youtube.com/watch?v=...',
      applyCustomUrl: 'Use URL',
      close: 'Close',
    },
    queue: {
      title: 'Downloads',
      activeSummary: '{active} active · {queued} queued',
      pauseAll: 'Pause all',
      resumeAll: 'Resume all',
      clearCompleted: 'Clear completed',
      filterAll: 'All',
      filterActive: 'Active',
      filterCompleted: 'Completed',
      filterFailed: 'Failed',
      pause: 'Pause',
      resume: 'Resume',
      cancel: 'Cancel',
      retry: 'Retry',
      openFile: 'Open file',
      openTranscript: 'Open transcript',
      fixCookies: 'Browser cookies',
      waiting: 'Queued',
      paused: 'Paused',
      completed: 'Completed',
      cancelled: 'Cancelled',
      retryAttempt: 'Attempt {n}/{max}',
      emptyTitle: 'Download queue is empty',
      emptyDesc: 'Paste any supported link on Home to start downloading.',
    },
    library: {
      title: 'Library',
      subtitle: 'Completed downloads and saved AI-ready transcripts',
      searchPlaceholder: 'Search by title, format, or source...',
      filterAll: 'All',
      filterVideo: 'Video',
      filterAudio: 'Audio',
      filterPlaylist: 'Playlists',
      filterTranscript: 'Transcripts',
      sortNewest: 'Newest first',
      sortTitle: 'Title A–Z',
      openFile: 'Open file',
      openFolder: 'Open folder',
      viewTranscript: 'View transcript',
      copyUrl: 'Copy URL',
      remove: 'Remove',
      emptyTitle: 'No matching items',
      emptyDesc: 'Try a different search query or download new media from Home.',
    },
    transcript: {
      copyForAi: 'Copy for AI',
      copiedForAi: 'Copied for AI',
      exportBtn: 'Export file',
      transcribeWhisperBtn: 'Run Whisper',
      sourcePrefix: 'Source:',
      formats: {
        txt: 'TXT',
        timestamps: 'Timestamps',
        srt: 'SRT',
        markdown: 'Markdown',
        json: 'JSON',
      },
      promptLabel: 'Prompt',
      promptDefault: 'Summarize the following transcript into key bullet points and takeaways.',
      promptChips: {
        summarize: 'Quick summary',
        bullets: 'Key points',
        study: 'Study notes',
        translate: 'Translate',
      },
      statsWords: '{count} words',
      statsTokens: '~{count} tokens',
      chunkToggle: 'Chunk for long videos',
      chunkCopy: 'Copy chunk {index}',
      chunkPart: 'Part {index} of {total}',
      whisperDialogTitle: 'Local Whisper Transcription',
      whisperDialogBody:
        'No captions were found for this video. Local transcription will take about {mins} min using the {model} model. Continue?',
      whisperModelLabel: 'Whisper model',
      whisperLangLabel: 'Speech language',
      whisperContinue: 'Start transcription',
      whisperCancel: 'Cancel',
      whisperRunning: 'Transcribing locally...',
      fallbackBadge: {
        manual_subtitles: 'Manual subtitles',
        auto_cleaned: 'Cleaned auto-captions',
        whisper: 'Local Whisper',
      },
    },
    settings: {
      title: 'Settings',
      defaultPresetTitle: 'Default preset',
      defaultPresetDesc: 'Applied when selecting quick presets on Home',
      templateTitle: 'File naming template',
      templateDesc: 'Tokens: {artist}, {title}, {index}, {channel}',
      templatePreview: 'Preview:',
      folderTitle: 'Download folder',
      folderDesc: 'Default destination directory',
      browseBtn: 'Browse',
      cookiesTitle: 'Browser cookies',
      cookiesDesc: 'For age-restricted or account-only downloads',
      whisperTitle: 'Whisper model',
      whisperDesc: 'Arabic + English · downloaded on demand',
      whisperLangTitle: 'Whisper language override',
      whisperLangDesc: 'Helpful when Arabic & English are mixed',
      skipArabicAutoTitle: 'Skip low-quality Arabic auto-captions',
      skipArabicAutoDesc: 'Fallback directly to Whisper when manual Arabic subs are absent',
      ytdlpTitle: 'yt-dlp engine',
      ytdlpDesc: 'Version {ver} · auto-updates in AppData',
      updateNow: 'Update now',
      updating: 'Updating...',
      redownloadBtn: 'Re-download yt-dlp',
      parallelTitle: 'Parallel downloads',
      parallelDesc: 'Maximum simultaneous active items',
      clipboardTitle: 'Clipboard watcher',
      clipboardDesc: 'Offer to import copied links automatically',
      appearanceTitle: 'Language & appearance',
      appearanceDesc: 'Arabic RTL / English LTR and Dark / Light / System theme',
      themeDark: 'Dark',
      themeLight: 'Light',
      themeSystem: 'System',
      aboutBtn: 'About & Licenses',
      onboardingBtn: 'Run setup wizard',
      aboutTitle: 'About OurTube & Third-Party Licenses',
      aboutDesc:
        'Open-source MIT desktop & web downloader developed by Youssif Ebrahim for media and AI-ready transcripts. Users are responsible for respecting copyright and platform terms.',
      developedByTitle: 'Developer',
      developedByDesc: 'Youssif Ebrahim · Open-source MIT License',
      licensesHeading: 'Bundled & Sidecar Components',
    },
    onboarding: {
      title: 'Welcome to OurTube',
      stepOf: 'Step {step} of 3',
      step1Title: 'Choose language & appearance',
      step1Desc: 'You can change these anytime in Settings.',
      step2Title: 'Sidecar engine & download folder',
      step2Desc: 'yt-dlp is stored in AppData so it can self-update cleanly.',
      step2Downloading: 'Fetching and verifying yt-dlp...',
      step2Ready: 'Engines ready (yt-dlp + ffmpeg)',
      step3Title: 'Usage & copyright notice',
      step3Desc:
        'You are responsible for respecting copyright and the terms of service of any platform you download from.',
      step3SpotifyNote:
        'Spotify links are never downloaded from Spotify (DRM); tracks are matched on YouTube Music and tagged with Spotify metadata.',
      step3DrmNote: 'DRM-protected platforms (Netflix, Shahid, Disney+) are out of scope.',
      acknowledgeLabel: 'I understand and want to continue',
      nextBtn: 'Next',
      backBtn: 'Back',
      finishBtn: 'Start using OurTube',
    },
    toasts: {
      notificationsRegion: 'Notifications',
      close: 'Dismiss notification',
      urlRequired: 'Please paste a valid URL first.',
      queuedAdded: 'Added {count} item(s) to Downloads.',
      copiedClipboard: 'Copied to clipboard.',
      ytdlpUpdated: 'yt-dlp updated to the latest release.',
      ytdlpRedownloaded: 'yt-dlp re-downloaded cleanly.',
      whisperDone: 'Local Whisper transcription completed.',
      folderUpdated: 'Download folder updated.',
      openedFile: 'Opened file: {name}',
      openedFolder: 'Opened folder: {path}',
      exportedTranscript: 'Exported transcript file.',
    },
  },
};

export function interpolate(template: string, vars: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (_, key) => String(vars[key] ?? ''));
}
