import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import AppIcon from "../components/AppIcon";
import { useAccessibility } from "../context/AccessibilityContext";
import { useLibrary } from "../context/LibraryContext";
import ReaderSidebar from "../components/ReaderSidebar";
import usePdfOutline from "../hooks/usePdfOutline";
import usePdfRenderer, { DEFAULT_PDF_ZOOM } from "../hooks/usePdfRenderer";
import useTextToSpeech from "../hooks/useTextToSpeech";
import { API_ORIGIN, fetchBookContent, getBookFileUrl } from "../services/api";
import { formatBookTitle } from "../utils/bookTitle";
import { useKeyboardNavigation } from "../utils/hof/withKeyboardNavigation";

const BOOK_CONTENT = {
  ar: {
    dir: "rtl",
    lang: "ar",
    fontClass: "font-reading-ar",
    alignClass: "text-right",
    badgeText: "[AR] RTL — Amiri",
    badgeClasses: "bg-badge-ar-bg text-badge-ar-text border-badge-ar-border",
    ttsText: "استمع بالعربية",
    ttsLang: "ar-SA",
    chapter: "الفصل الأول: موكب في إيرهنرانغ",
    paragraphs: [
      "سأروي حكايتي كما لو كنت أقف على عتبة فصل الشتاء الطويل، حين تكسو الثلوج البيضاء أسطح مدينة إيرهنرانغ الحجرية وتصمت الرياح الباردة فوق الميناء القديم. لم يكن وصولي إلى هذا العالم سهلاً، فقد استغرق الأمر شهورًا من التأمل والإنصات قبل أن أبدأ بفهم إيقاع الحياة هنا.",
      "في صباح ذلك اليوم الصافي، تجمّع الناس على طول الجسر العتيق المطل على الخليج المتجمد. كانت الأعلام المنسوجة بألوان هادئة ترفرف ببطء في الهواء النقي، بينما تعالت أصوات الأبواق النحاسية لتعلن بداية الاحتفال السنوي الذي ينتظره الجميع بصبر ووقار.",
      "توقفتُ قليلًا لأتأمل الوجوه من حولي؛ كان الهدوء يغمر المكان رغم كثرة الحضور، وكأن كل فرد يعرف دوره تمامًا دون عجلة أو صخب. أدركتُ حينها أن الصبر ليس مجرد فضيلة في هذا الكوكب، بل هو أسلوب حياة يربط بين السكان وطبيعة أرضهم القاسية.",
    ],
    prevLabel: "الصفحة السابقة",
    nextLabel: "الصفحة التالية",
    prevArrow: "arrow_forward",
    nextArrow: "arrow_back",
    pagePrefix: "صفحة ",
    pageOf: " من ",
  },
  fr: {
    dir: "ltr",
    lang: "fr",
    fontClass: "font-reading-latin",
    alignClass: "text-left",
    badgeText: "[FR] LTR — Merriweather",
    badgeClasses:
      "bg-badge-latin-bg text-badge-latin-text border-badge-latin-border",
    ttsText: "Écouter en français",
    ttsLang: "fr-FR",
    chapter: "Chapitre 1 : Une parade à Erhenrang",
    paragraphs: [
      "Je vais faire mon rapport comme si je me tenais sur le seuil du long hiver, alors que la neige blanche recouvre les toits de pierre d’Erhenrang et que le vent glacé s’apaise au-dessus du vieux port. Mon arrivée sur ce monde ne fut pas simple ; il me fallut des mois d’écoute avant d’en saisir le rythme.",
      "En ce matin limpide, la foule s’était rassemblée le long du pont ancien qui domine la baie gelée. Des bannières tissées aux teintes calmes flottaient lentement dans l’air pur, tandis que les trompettes de cuivre annonçaient l’ouverture de la cérémonie annuelle.",
      "Je m’arrêtai un instant pour observer les visages autour de moi ; une sérénité profonde régnait malgré l’affluence, comme si chacun connaissait exactement sa place sans hâte ni tumulte.",
    ],
    prevLabel: "Page précédente",
    nextLabel: "Page suivante",
    prevArrow: "arrow_back",
    nextArrow: "arrow_forward",
    pagePrefix: "Page ",
    pageOf: " sur ",
  },
  en: {
    dir: "ltr",
    lang: "en",
    fontClass: "font-reading-latin",
    alignClass: "text-left",
    badgeText: "[EN] LTR — Merriweather",
    badgeClasses:
      "bg-badge-latin-bg text-badge-latin-text border-badge-latin-border",
    ttsText: "Listen in English",
    ttsLang: "en-US",
    chapter: "Chapter 1: A Parade in Erhenrang",
    paragraphs: [
      "I shall make my report as if I stood at the threshold of the long winter, when white snow settles across the stone rooftops of Erhenrang and the cold wind grows quiet above the old harbor. My arrival on this world was never simple; it took months of patient listening before I understood its rhythm.",
      "On that crisp morning, crowds gathered along the ancient bridge overlooking the frozen bay. Woven banners in calm colors drifted slowly in the clear air while brass horns announced the beginning of the yearly ceremony.",
      "I paused for a moment to watch the faces around me; a deep stillness filled the square despite the numbers, as though every person knew their part without haste or noise.",
    ],
    prevLabel: "Previous Page",
    nextLabel: "Next Page",
    prevArrow: "arrow_back",
    nextArrow: "arrow_forward",
    pagePrefix: "Page ",
    pageOf: " of ",
  },
};

const LANGUAGES = [
  { key: "ar", label: "العربية (RTL)" },
  { key: "fr", label: "Français (LTR)" },
  { key: "en", label: "English (LTR)" },
];

const MIN_ZOOM = 0.5;
const MAX_ZOOM = 3.5;
const ZOOM_STEP = 0.25;
const MAX_SEARCH_RESULTS = 500;

const ZOOM_PRESETS = [50, 75, 100, 125, 150, 200];

const RPDF_TOOL_BTN =
  "rpdf-tool-btn inline-flex items-center justify-center min-w-[48px] min-h-[48px] px-2 rounded-md shrink-0 whitespace-nowrap";

const RPDF_PILL_BTN =
  "rpdf-pill-btn inline-flex items-center justify-center gap-2 min-h-[48px] px-3 rounded-full font-label text-label-md shrink-0 whitespace-nowrap";

function absolutizeCoverUrls(doc) {
  const origin = API_ORIGIN.replace(/\/$/, "");
  doc.querySelectorAll("[src], [href], image").forEach((element) => {
    for (const attr of ["src", "href", "xlink:href"]) {
      const value = element.getAttribute(attr);
      if (value && value.startsWith("/covers/")) {
        element.setAttribute(attr, `${origin}${value}`);
      }
    }
  });
}

function sanitizeReaderHtml(rawHtml) {
  if (!rawHtml) return "";
  try {
    const doc = new DOMParser().parseFromString(rawHtml, "text/html");
    doc
      .querySelectorAll(
        "script, style, iframe, object, embed, form, input, button, textarea, select, link, meta, base",
      )
      .forEach((node) => node.remove());
    doc.querySelectorAll("*").forEach((element) => {
      if (element.hasAttribute("style")) {
        element.style.removeProperty("letter-spacing");
      }
      for (const attr of Array.from(element.attributes)) {
        const name = attr.name.toLowerCase();
        if (name.startsWith("on") || name === "srcdoc" || name === "srcset") {
          element.removeAttribute(attr.name);
          continue;
        }
        if (
          (name === "href" || name === "src" || name === "xlink:href") &&
          /^\s*javascript:/i.test(attr.value)
        ) {
          element.removeAttribute(attr.name);
        }
      }
      if (element.tagName === "A") {
        const href = element.getAttribute("href");
        if (href && !href.startsWith("#")) element.removeAttribute("href");
      }
    });
    absolutizeCoverUrls(doc);
    return doc.body ? doc.body.innerHTML : "";
  } catch {
    return "";
  }
}

function clampPage(page, total) {
  const max = Math.max(1, Number(total) || 1);
  const value = Math.round(Number(page) || 1);
  return Math.min(max, Math.max(1, value));
}

export default function EbookReader() {
  const { id } = useParams();
  const { books, isLoading } = useLibrary();
  const book = books.find((item) => String(item.id) === String(id));

  if (!book) {
    return (
      <main className="min-h-screen bg-surface text-on-surface font-body flex items-center justify-center p-page-margin">
        <section className="max-w-lg w-full bg-surface-card border-2 border-outline-strong rounded-md p-gutter-xl flex flex-col items-center gap-gutter-md text-center">
          <AppIcon
            name={isLoading ? "hourglass_top" : "menu_book"}
            size={48}
            className="text-primary"
          />
          <h1 className="font-headline text-headline-lg text-on-surface">
            {isLoading ? "جارٍ تحميل الكتاب..." : "تعذّر العثور على الكتاب"}
          </h1>
          <p
            role="status"
            aria-live="polite"
            className="font-body text-body-lg text-on-surface-muted"
          >
            {isLoading
              ? "يرجى الانتظار لحظات."
              : "قد يكون الكتاب غير موجود في المكتبة."}
          </p>
          {!isLoading ? (
            <Link
              to="/shelves"
              className="inline-flex items-center justify-center min-h-[52px] px-gutter-lg py-3 bg-primary hover:bg-primary-hover text-on-primary rounded-md font-label text-label-lg focus-visible:outline focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-outline-strong"
            >
              العودة إلى الأرفف
            </Link>
          ) : null}
        </section>
      </main>
    );
  }

  return <ReaderContent key={book.id} book={book} />;
}

function ReaderContent({ book }) {
  const { announce, updateBookProgress } = useLibrary();
  const { highContrast } = useAccessibility();
  const displayTitle = formatBookTitle(book.title || book.fileName);
  const isPdf = String(book.format || "").toUpperCase() === "PDF";
  const savedLocation =
    book.lastLocation && typeof book.lastLocation === "object"
      ? book.lastLocation
      : null;
  const savedPage = useMemo(() => {
    const fromLocation = Number(savedLocation?.page);
    if (Number.isFinite(fromLocation) && fromLocation > 0)
      return Math.round(fromLocation);
    const fromProgress = Number(book.currentPage);
    return Number.isFinite(fromProgress) && fromProgress > 0
      ? Math.round(fromProgress)
      : 1;
  }, [savedLocation, book.currentPage]);
  const savedScrollRatio = Number(savedLocation?.scrollRatio);
  const initialScrollRatio = Number.isFinite(savedScrollRatio)
    ? Math.min(1, Math.max(0, savedScrollRatio))
    : 0;

  const [currentLang, setCurrentLang] = useState(
    BOOK_CONTENT[book.language] ? book.language : "ar",
  );
  const [currentPage, setCurrentPage] = useState(savedPage);
  const [content, setContent] = useState(null);
  const [contentLoading, setContentLoading] = useState(true);
  const [contentError, setContentError] = useState("");
  const [pdfMode, setPdfMode] = useState("original");
  const [accessibleMode, setAccessibleMode] = useState(false);
  const [zoom, setZoom] = useState(DEFAULT_PDF_ZOOM);
  const [zoomMode, setZoomMode] = useState("custom");
  const [resumeNotice, setResumeNotice] = useState("");
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [searchOpen, setSearchOpen] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState([]);
  const [searchIndex, setSearchIndex] = useState(-1);
  const [searchLoading, setSearchLoading] = useState(false);
  const [pageDraft, setPageDraft] = useState(null);
  const [liveMessage, setLiveMessage] = useState("");
  const [isFullscreen, setIsFullscreen] = useState(false);

  const fitWidth = zoomMode === "fit-width";
  const canvasRef = useRef(null);
  const pageInputRef = useRef(null);
  const canvasWrapRef = useRef(null);
  const searchInputRef = useRef(null);
  const searchToggleRef = useRef(null);
  const scrollRatioRef = useRef(initialScrollRatio);
  const initialPageRef = useRef(savedPage);
  const initialProgressRef = useRef(Number(book.progress) || 0);
  const scrollTimerRef = useRef(null);
  const latestRef = useRef({
    page: savedPage,
    total: 1,
    scrollRatio: initialScrollRatio,
  });

  const handlePdfLoaded = useCallback(
    (doc) => {
      const target = clampPage(initialPageRef.current, doc.numPages || 1);
      setCurrentPage(target);
      if (target > 1 || initialProgressRef.current > 0) {
        const message = `تمت المتابعة من الصفحة ${target} / Resumed at Page ${target}`;
        setResumeNotice(message);
        announce(message);
      }
    },
    [announce],
  );

  const {
    pdfDoc,
    numPages: pdfNumPages,
    loading: pdfLoading,
    error: pdfError,
    pageText: pdfPageText,
  } = usePdfRenderer({
    enabled: isPdf,
    url: getBookFileUrl(book.id),
    currentPage,
    zoom,
    fitWidth,
    mode: pdfMode,
    containerRef: canvasWrapRef,
    canvasRef,
    onLoaded: handlePdfLoaded,
  });

  const pdfOutline = usePdfOutline(pdfDoc, {
    enabled: isPdf && Boolean(pdfDoc),
    totalPages: isPdf && pdfDoc ? pdfNumPages : 0,
    pageLabelPrefix: (BOOK_CONTENT[book.language] || BOOK_CONTENT.en)
      .pagePrefix,
  });

  const chapters = useMemo(() => content?.chapters || [], [content]);
  const totalPages = isPdf
    ? Math.max(1, pdfNumPages || Number(book.pages) || chapters.length || 280)
    : Math.max(1, chapters.length || Number(book.pages) || 280);
  const clampedPage = clampPage(currentPage, totalPages);
  const hasRealContent = isPdf ? Boolean(pdfDoc) : chapters.length > 0;
  const activeLang = hasRealContent ? book.language : currentLang;
  const cfg = BOOK_CONTENT[activeLang] || BOOK_CONTENT.en;
  const effectiveMode = isPdf
    ? pdfMode
    : accessibleMode
      ? "accessible"
      : "original";
  const contrastPage =
    Boolean(highContrast) || effectiveMode === "accessible";
  const zoomPercent = Math.round(zoom * 100);
  const zoomSelectValue =
    zoomMode === "fit-width" || zoomMode === "fit-page"
      ? zoomMode
      : String(zoomPercent);
  const zoomPresets = ZOOM_PRESETS.includes(zoomPercent)
    ? ZOOM_PRESETS
    : [...ZOOM_PRESETS, zoomPercent].sort((a, b) => a - b);
  const searchStatus = searchLoading
    ? "…"
    : `${searchIndex >= 0 ? searchIndex + 1 : 0} من ${searchResults.length}`;

  const apiChapter = !isPdf ? chapters[clampedPage - 1] : null;
  const pdfFallbackChapter = isPdf ? chapters[clampedPage - 1] : null;
  const apiChapterHtml = apiChapter?.html || "";
  const activePdfPageText =
    pdfPageText.page === clampedPage ? pdfPageText.text : "";
  const chapterTitle = isPdf
    ? `${cfg.pagePrefix}${clampedPage}`
    : apiChapter?.title || cfg.chapter;
  const sanitizedChapterHtml = useMemo(
    () => (apiChapterHtml ? sanitizeReaderHtml(apiChapterHtml) : ""),
    [apiChapterHtml],
  );
  const parsedParagraphs = useMemo(() => {
    if (isPdf) {
      const text = activePdfPageText || pdfFallbackChapter?.text || "";
      return text
        .split(/\n+/)
        .map((paragraph) => paragraph.trim())
        .filter(Boolean);
    }
    const text = apiChapter?.text || "";
    const fromText = text
      .split(/\n+/)
      .map((paragraph) => paragraph.trim())
      .filter(Boolean);
    return fromText.length > 0 ? fromText : cfg.paragraphs;
  }, [
    isPdf,
    activePdfPageText,
    pdfFallbackChapter,
    apiChapter,
    cfg.paragraphs,
  ]);

  const readableText = parsedParagraphs.join(" ");

  const tts = useTextToSpeech({
    text: readableText,
    lang: cfg.ttsLang,
    rate: 1,
    onEnd: () => setLiveMessage("تمت القراءة الصوتية."),
    onError: () => setLiveMessage("تعذّرت القراءة الصوتية لهذا الكتاب."),
  });

  useEffect(() => {
    let cancelled = false;
    async function loadContent() {
      setContentLoading(true);
      setContentError("");
      try {
        const result = await fetchBookContent(book.id);
        if (cancelled) return;
        setContent(result);
        if (!isPdf && result.chapters.length > 0) {
          const target = clampPage(
            initialPageRef.current,
            result.chapters.length,
          );
          setCurrentPage(target);
          if (target > 1 || initialProgressRef.current > 0) {
            const message = `تمت المتابعة من الصفحة ${target} / Resumed at Page ${target}`;
            setResumeNotice(message);
            announce(message);
          }
          const ratio = scrollRatioRef.current;
          requestAnimationFrame(() => {
            requestAnimationFrame(() => {
              const max =
                document.documentElement.scrollHeight - window.innerHeight;
              if (max > 0 && ratio > 0) window.scrollTo(0, max * ratio);
            });
          });
        }
      } catch (error) {
        if (cancelled) return;
        setContentError(error.message || "content unavailable");
        console.warn(
          "[reader] content unavailable, using preview text:",
          error.message,
        );
      } finally {
        if (!cancelled) setContentLoading(false);
      }
    }
    loadContent();
    return () => {
      cancelled = true;
    };
  }, [book.id, isPdf, announce]);

  useEffect(() => {
    if (!resumeNotice) return undefined;
    const timer = setTimeout(() => setResumeNotice(""), 6500);
    return () => clearTimeout(timer);
  }, [resumeNotice]);

  useEffect(() => {
    const syncFullscreen = () =>
      setIsFullscreen(Boolean(document.fullscreenElement));
    syncFullscreen();
    document.addEventListener("fullscreenchange", syncFullscreen);
    return () =>
      document.removeEventListener("fullscreenchange", syncFullscreen);
  }, []);

  useEffect(() => {
    if (!isPdf || !pdfDoc || zoomMode !== "fit-page") return undefined;
    let cancelled = false;
    let measure = null;
    async function setupFitPage() {
      try {
        const page = await pdfDoc.getPage(
          clampPage(currentPage, pdfDoc.numPages),
        );
        if (cancelled) return;
        const viewport = page.getViewport({ scale: 1 });
        measure = () => {
          const container = canvasWrapRef.current;
          if (!container) return;
          const styles = window.getComputedStyle(container);
          const horizontalPadding =
            (Number.parseFloat(styles.paddingLeft) || 0) +
            (Number.parseFloat(styles.paddingRight) || 0);
          const contentWidth = Math.max(
            280,
            container.clientWidth - horizontalPadding - 8,
          );
          const availableHeight = Math.max(
            320,
            window.innerHeight - 48 - 96,
          );
          const fitZoom = Math.min(
            1,
            (availableHeight * viewport.width) /
              (viewport.height * contentWidth),
          );
          const clampedZoom = Math.min(
            MAX_ZOOM,
            Math.max(MIN_ZOOM, Math.round(fitZoom * 100) / 100),
          );
          setZoom(clampedZoom);
        };
        measure();
        window.addEventListener("resize", measure);
      } catch {
        if (!cancelled) setLiveMessage("تعذّر ضبط ملاءمة الصفحة.");
      }
    }
    setupFitPage();
    return () => {
      cancelled = true;
      if (measure) window.removeEventListener("resize", measure);
    };
  }, [currentPage, isPdf, pdfDoc, sidebarOpen, zoomMode]);

  useEffect(() => {
    const query = searchQuery.trim().toLocaleLowerCase();
    if (!query) return undefined;
    let cancelled = false;
    const timeout = setTimeout(async () => {
      setSearchLoading(true);
      const results = [];
      try {
        if (isPdf && pdfDoc) {
          const pageCount = pdfDoc.numPages || 0;
          for (
            let pageNumber = 1;
            pageNumber <= pageCount && results.length < MAX_SEARCH_RESULTS;
            pageNumber += 1
          ) {
            if (cancelled) return;
            const page = await pdfDoc.getPage(pageNumber);
            const textContent = await page.getTextContent();
            if (cancelled) return;
            const text = (textContent.items || [])
              .map((item) => (typeof item.str === "string" ? item.str : ""))
              .join(" ")
              .replace(/\s+/g, " ")
              .toLocaleLowerCase();
            let fromIndex = 0;
            while (text && (fromIndex = text.indexOf(query, fromIndex)) !== -1) {
              results.push({ page: pageNumber });
              fromIndex += Math.max(1, query.length);
              if (results.length >= MAX_SEARCH_RESULTS) break;
            }
          }
        } else if (!isPdf && chapters.length > 0) {
          chapters.forEach((chapter, index) => {
            if (results.length >= MAX_SEARCH_RESULTS) return;
            let text = chapter.text || "";
            if (!text && chapter.html) {
              const doc = new DOMParser().parseFromString(
                chapter.html,
                "text/html",
              );
              text = doc.body?.textContent || "";
            }
            const normalized = text
              .replace(/\s+/g, " ")
              .toLocaleLowerCase();
            let fromIndex = 0;
            while (
              normalized &&
              (fromIndex = normalized.indexOf(query, fromIndex)) !== -1
            ) {
              results.push({ page: index + 1 });
              fromIndex += Math.max(1, query.length);
              if (results.length >= MAX_SEARCH_RESULTS) break;
            }
          });
        }
        if (!cancelled) setSearchResults(results);
      } catch (searchError) {
        if (!cancelled) {
          setSearchResults([]);
          setLiveMessage("تعذّر البحث داخل الكتاب.");
          console.warn("[reader] search failed:", searchError);
        }
      } finally {
        if (!cancelled) setSearchLoading(false);
      }
    }, 250);
    return () => {
      cancelled = true;
      clearTimeout(timeout);
    };
  }, [chapters, isPdf, pdfDoc, searchQuery]);

  useEffect(() => {
    latestRef.current = {
      page: clampedPage,
      total: totalPages,
      scrollRatio: scrollRatioRef.current,
    };
  });

  const saveProgress = useCallback(
    (overrides = {}) => {
      const base = latestRef.current;
      const total = Math.max(1, Number(overrides.total ?? base.total) || 1);
      const page = clampPage(overrides.page ?? base.page, total);
      const progress = Math.round((page / total) * 100);
      const scrollRatio =
        typeof overrides.scrollRatio === "number"
          ? Math.min(1, Math.max(0, overrides.scrollRatio))
          : base.scrollRatio;
      const lastLocation = {
        page,
        chapterIndex: page - 1,
        scrollRatio,
      };
      latestRef.current = { page, total, scrollRatio };
      updateBookProgress(book.id, {
        progress,
        currentPage: page,
        lastLocation,
      });
    },
    [book.id, updateBookProgress],
  );

  useEffect(() => {
    if (isPdf || chapters.length === 0) return undefined;
    function handleScroll() {
      const max = document.documentElement.scrollHeight - window.innerHeight;
      const ratio =
        max > 0 ? Math.min(1, Math.max(0, window.scrollY / max)) : 0;
      scrollRatioRef.current = ratio;
      latestRef.current = { ...latestRef.current, scrollRatio: ratio };
      if (scrollTimerRef.current) clearTimeout(scrollTimerRef.current);
      scrollTimerRef.current = setTimeout(() => {
        scrollTimerRef.current = null;
        saveProgress({ scrollRatio: ratio });
      }, 600);
    }
    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", handleScroll);
      if (scrollTimerRef.current) {
        clearTimeout(scrollTimerRef.current);
        scrollTimerRef.current = null;
        if (scrollRatioRef.current > 0)
          saveProgress({ scrollRatio: scrollRatioRef.current });
      }
    };
  }, [isPdf, chapters.length, saveProgress]);

  useEffect(() => {
    function handlePageHide() {
      saveProgress();
    }
    function handleVisibility() {
      if (document.visibilityState === "hidden") saveProgress();
    }
    window.addEventListener("pagehide", handlePageHide);
    document.addEventListener("visibilitychange", handleVisibility);
    return () => {
      window.removeEventListener("pagehide", handlePageHide);
      document.removeEventListener("visibilitychange", handleVisibility);
      saveProgress();
    };
  }, [saveProgress]);

  function handleLanguageChange(langKey) {
    if (tts.isSpeaking) tts.stop();
    setCurrentLang(langKey);
    setLiveMessage(
      `${BOOK_CONTENT[langKey].ttsText} — ${BOOK_CONTENT[langKey].badgeText}`,
    );
  }

  function setReadingMode(nextMode) {
    if (tts.isSpeaking) tts.stop();
    if (isPdf) {
      setPdfMode(nextMode);
    } else {
      setAccessibleMode(nextMode === "accessible");
    }
    setLiveMessage(
      nextMode === "accessible"
        ? "تم تفعيل وضع النص الميسر."
        : isPdf
          ? "تمت العودة إلى عرض صفحة PDF الأصلية."
          : "تمت العودة إلى عرض الصفحة الأصلي.",
    );
  }

  function handleTtsToggle() {
    if (!tts.isSupported) {
      setLiveMessage("القراءة الصوتية غير مدعومة في هذا المتصفح.");
      return;
    }
    if (tts.isSpeaking) {
      tts.stop();
      setLiveMessage("تم إيقاف القراءة الصوتية مؤقتًا.");
      return;
    }
    if (!readableText.trim()) {
      setLiveMessage("لا يوجد نص متاح للقراءة الصوتية في هذا الموضع.");
      return;
    }
    const started = tts.start();
    if (started) setLiveMessage(cfg.ttsText);
  }

  const { isSpeaking: isTtsSpeaking, stop: stopTts } = tts;

  const goToPage = useCallback(
    (page) => {
      const next = clampPage(page, totalPages);
      if (isTtsSpeaking) stopTts();
      setCurrentPage(next);
      if (!isPdf) {
        scrollRatioRef.current = 0;
        window.scrollTo(0, 0);
      }
      const nextPercent = Math.round((next / totalPages) * 100);
      setLiveMessage(
        `${cfg.pagePrefix}${next}${cfg.pageOf}${totalPages} — ${nextPercent}%`,
      );
      saveProgress({
        page: next,
        total: totalPages,
        scrollRatio: isPdf ? latestRef.current.scrollRatio : 0,
      });
    },
    [
      cfg.pageOf,
      cfg.pagePrefix,
      isPdf,
      isTtsSpeaking,
      saveProgress,
      stopTts,
      totalPages,
    ],
  );

  const changePage = useCallback(
    (delta) => {
      goToPage(clampedPage + delta);
    },
    [clampedPage, goToPage],
  );

  function handlePageInputChange(event) {
    setPageDraft(event.target.value.replace(/\D/g, "").slice(0, 6));
  }

  function resetPageDraft() {
    setPageDraft(null);
  }

  function handlePageInputKeyDown(event) {
    if (event.key !== "Escape") return;
    event.preventDefault();
    event.stopPropagation();
    setPageDraft(null);
    pageInputRef.current?.blur();
  }

  function handlePageJumpSubmit(event) {
    event.preventDefault();
    const rawValue = pageDraft ?? String(clampedPage);
    const parsed = Number.parseInt(rawValue, 10);
    if (!Number.isFinite(parsed)) {
      setPageDraft(null);
      return;
    }
    const target = clampPage(parsed, totalPages);
    setPageDraft(null);
    goToPage(target);
  }

  useKeyboardNavigation({
    target: "window",
    isRtl: cfg.dir === "rtl",
    onNext: () => changePage(1),
    onPrev: () => changePage(-1),
  });

  function adjustZoom(delta) {
    setZoomMode("custom");
    const nextZoom = Math.min(
      MAX_ZOOM,
      Math.max(MIN_ZOOM, Math.round((zoom + delta) * 100) / 100),
    );
    setZoom(nextZoom);
    setLiveMessage(`مستوى التكبير ${Math.round(nextZoom * 100)}%`);
  }

  function handleZoomSelectChange(event) {
    const value = event.target.value;
    if (value === "fit-width") {
      setZoomMode("fit-width");
      setZoom(1);
      setLiveMessage("تم تفعيل ملء العرض بنسبة 95% من عرض الشاشة.");
      return;
    }
    if (value === "fit-page") {
      setZoomMode("fit-page");
      setLiveMessage("تم تفعيل ملاءمة الصفحة.");
      return;
    }
    const next = Number(value) / 100;
    if (!Number.isFinite(next)) return;
    setZoomMode("custom");
    setZoom(Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, next)));
    setLiveMessage(`مستوى التكبير ${value}%`);
  }

  async function toggleFullscreen() {
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen?.();
        setLiveMessage("تم إيقاف وضع ملء الشاشة.");
      } else if (document.documentElement.requestFullscreen) {
        await document.documentElement.requestFullscreen();
        setLiveMessage("تم تفعيل وضع ملء الشاشة.");
      } else {
        setLiveMessage("وضع ملء الشاشة غير مدعوم في هذا المتصفح.");
      }
    } catch {
      setLiveMessage("تعذّر تبديل وضع ملء الشاشة.");
    }
  }

  function handleSearchQueryChange(event) {
    const value = event.target.value;
    setSearchQuery(value);
    setSearchIndex(-1);
    if (value.trim()) {
      setSearchLoading(true);
    } else {
      setSearchResults([]);
      setSearchLoading(false);
    }
  }

  function handleSearchKeyDown(event) {
    if (event.key === "Enter") {
      event.preventDefault();
      stepSearch(event.shiftKey ? -1 : 1);
      return;
    }
    if (event.key === "Escape") {
      event.preventDefault();
      closeSearch();
    }
  }

  function stepSearch(direction) {
    if (searchResults.length === 0) {
      setLiveMessage("لا توجد نتائج بحث.");
      return;
    }
    const nextIndex =
      searchIndex < 0
        ? direction > 0
          ? 0
          : searchResults.length - 1
        : (searchIndex + direction + searchResults.length) %
          searchResults.length;
    const result = searchResults[nextIndex];
    setSearchIndex(nextIndex);
    if (result.page !== clampedPage) goToPage(result.page);
    setLiveMessage(
      `نتيجة البحث ${nextIndex + 1} من ${searchResults.length} — صفحة ${result.page}`,
    );
  }

  function closeSearch() {
    setSearchOpen(false);
    setLiveMessage("تم إغلاق البحث داخل الكتاب.");
    requestAnimationFrame(() => searchToggleRef.current?.focus());
  }

  function toggleSearch() {
    if (searchOpen) {
      closeSearch();
      return;
    }
    setSearchOpen(true);
    setLiveMessage("تم إظهار البحث داخل الكتاب.");
    requestAnimationFrame(() => searchInputRef.current?.focus());
  }

  const tocItems = useMemo(() => {
    if (isPdf) {
      return pdfOutline.items.map((item) => ({
        key: item.id,
        page: item.pageNumber,
        label: item.title,
        depth: item.depth || 0,
      }));
    }
    if (chapters.length > 0) {
      return chapters.map((chapter, index) => ({
        key: `chapter-${index + 1}`,
        page: index + 1,
        label: chapter.title || `القسم ${index + 1}`,
        depth: 0,
      }));
    }
    return [1, 2, 3].map((chapter) => ({
      key: `preview-${chapter}`,
      page: chapter,
      label: `Chapter ${chapter} / الفصل ${chapter === 1 ? "الأول" : chapter === 2 ? "الثاني" : "الثالث"}`,
      depth: 0,
    }));
  }, [isPdf, pdfOutline.items, chapters]);

  const tocLoading = isPdf
    ? tocItems.length === 0 && (pdfOutline.loading || (pdfLoading && !pdfDoc))
    : contentLoading && tocItems.length === 0;

  const percent = Math.round((clampedPage / totalPages) * 100);
  const textLoading = isPdf
    ? (pdfLoading || contentLoading) && parsedParagraphs.length === 0
    : contentLoading && chapters.length === 0;

  return (
    <div
      dir={cfg.dir}
      lang={cfg.lang}
      style={{ "--reader-scale": zoom }}
      className="rpdf-shell min-h-screen font-body antialiased flex flex-col"
    >
      <a
        href="#reading-page"
        className="sr-only focus:not-sr-only focus:fixed focus:top-4 focus:right-4 focus:z-50 focus:px-gutter-lg focus:py-3 rpdf-tool-btn focus:rounded-md focus:font-label focus:text-label-lg focus:bg-[#38383D] focus:text-[#F1F1F1]"
      >
        انتقل إلى نص القراءة
      </a>

      {resumeNotice ? (
        <div
          role="status"
          aria-live="polite"
          className="rpdf-toast fixed top-[60px] left-1/2 -translate-x-1/2 z-50 max-w-[92vw] px-gutter-lg py-3 rounded-md shadow-lg flex items-center gap-gutter-sm font-label text-label-md text-center"
        >
          <AppIcon name="bookmark_added" size={24} />
          <span dir="auto">{resumeNotice}</span>
        </div>
      ) : null}

      <header className="rpdf-toolbar sticky top-0 z-30">
        <h1 className="sr-only">{displayTitle}</h1>
        <div className="w-full h-12 px-2 sm:px-3 grid grid-cols-[1fr_auto_1fr] items-center gap-2">
          <div className="flex min-w-0 items-center justify-self-start gap-2">
            <Link
              to="/shelves"
              aria-label="العودة للرف"
              title="العودة للرف"
              className={`${RPDF_TOOL_BTN} gap-2 px-2.5 font-label text-label-md lang-ar`}
            >
              <AppIcon
                name={cfg.dir === "rtl" ? "arrow_forward" : "arrow_back"}
                size={18}
              />
              <span className="hidden xl:inline">العودة للرف</span>
            </Link>

            <span className="rpdf-divider" aria-hidden="true" />

            <button
              type="button"
              aria-expanded={sidebarOpen}
              aria-controls="reader-sidebar"
              aria-label="إظهار أو إخفاء الشريط الجانبي"
              title="الشريط الجانبي"
              onClick={() => setSidebarOpen((previous) => !previous)}
              className={RPDF_TOOL_BTN}
            >
              <AppIcon name="dock_to_right" size={19} />
            </button>

            <button
              ref={searchToggleRef}
              type="button"
              aria-pressed={searchOpen}
              aria-expanded={searchOpen}
              aria-controls="reader-search-bar"
              aria-label="إظهار أو إخفاء البحث داخل الكتاب"
              title="بحث داخل الكتاب"
              onClick={toggleSearch}
              className={`${RPDF_TOOL_BTN} gap-2 px-2 font-label text-label-md`}
            >
              <AppIcon name="search" size={18} />
              <span className="hidden xl:inline whitespace-nowrap">بحث</span>
            </button>

            <span className="rpdf-divider hidden sm:block" aria-hidden="true" />

            <button
              type="button"
              aria-label={cfg.prevLabel}
              title={cfg.prevLabel}
              onClick={() => changePage(-1)}
              disabled={clampedPage <= 1}
              className={RPDF_TOOL_BTN}
            >
              <AppIcon name="arrow_upward" size={20} />
            </button>
            <button
              type="button"
              aria-label={cfg.nextLabel}
              title={cfg.nextLabel}
              onClick={() => changePage(1)}
              disabled={clampedPage >= totalPages}
              className={RPDF_TOOL_BTN}
            >
              <AppIcon name="arrow_downward" size={20} />
            </button>

            <form
              onSubmit={handlePageJumpSubmit}
              dir="ltr"
              className="rpdf-page-form inline-flex h-12 shrink-0 items-center"
            >
              <label htmlFor="reader-page-jump" className="sr-only">
                الانتقال إلى صفحة
              </label>
              <input
                ref={pageInputRef}
                id="reader-page-jump"
                type="text"
                inputMode="numeric"
                pattern="[0-9]*"
                autoComplete="off"
                aria-label={`الانتقال السريع إلى صفحة، الصفحة الحالية ${clampedPage} من ${totalPages}`}
                title="أدخل رقم الصفحة ثم اضغط Enter"
                value={pageDraft ?? String(clampedPage)}
                onChange={handlePageInputChange}
                onBlur={resetPageDraft}
                onKeyDown={handlePageInputKeyDown}
                onFocus={(event) => event.currentTarget.select()}
                className="h-12 w-12 min-w-[48px] border-0 bg-transparent px-1 text-center font-mono text-mono-badge font-bold outline-none"
              />
              <span aria-hidden="true" className="px-1">
                /
              </span>
              <span className="pe-2 tabular-nums">{totalPages}</span>
            </form>
          </div>

          <div
            dir="ltr"
            role="group"
            aria-label="التحكم في التكبير"
            className="hidden shrink-0 items-center justify-center justify-self-center gap-2 md:flex"
          >
            <button
              type="button"
              aria-label="تصغير حجم الصفحة (-)"
              title="تصغير"
              onClick={() => adjustZoom(-ZOOM_STEP)}
              disabled={zoomMode !== "fit-width" && zoomMode !== "fit-page" && zoom <= MIN_ZOOM}
              className={RPDF_TOOL_BTN}
            >
              <span
                aria-hidden="true"
                className="font-mono text-[24px] font-bold leading-none"
              >
                -
              </span>
            </button>

            <label htmlFor="reader-zoom-select" className="sr-only">
              مستوى التكبير
            </label>
            <select
              id="reader-zoom-select"
              aria-label="مستوى التكبير"
              value={zoomSelectValue}
              onChange={handleZoomSelectChange}
              className="rpdf-input min-w-[112px]"
            >
              <option value="fit-width">ملاءمة العرض</option>
              <option value="fit-page">ملاءمة الصفحة</option>
              {zoomPresets.map((preset) => (
                <option key={preset} value={String(preset)}>
                  {preset}%
                </option>
              ))}
            </select>

            <button
              type="button"
              aria-label="تكبير حجم الصفحة (+)"
              title="تكبير"
              onClick={() => adjustZoom(ZOOM_STEP)}
              disabled={zoomMode !== "fit-width" && zoomMode !== "fit-page" && zoom >= MAX_ZOOM}
              className={RPDF_TOOL_BTN}
            >
              <span
                aria-hidden="true"
                className="font-mono text-[24px] font-bold leading-none"
              >
                +
              </span>
            </button>
          </div>

          <nav
            aria-label="أدوات القارئ"
            className="flex min-w-0 items-center justify-end justify-self-end gap-2"
          >
            <button
              type="button"
              aria-pressed={tts.isSpeaking}
              aria-label={
                tts.isSpeaking ? "إيقاف الاستماع الصوتي TTS" : "استماع TTS"
              }
              title="استماع TTS"
              onClick={handleTtsToggle}
              className={RPDF_PILL_BTN}
            >
              <AppIcon
                name={tts.isSpeaking ? "stop_circle" : "volume_up"}
                size={17}
              />
              <span className="hidden xl:inline whitespace-nowrap">
                {tts.isSpeaking ? "إيقاف الاستماع" : "استماع"}
              </span>
            </button>

            <button
              type="button"
              aria-pressed={effectiveMode === "accessible"}
              aria-label="تبديل وضع النص / التباين"
              title="وضع النص / التباين"
              onClick={() =>
                setReadingMode(
                  effectiveMode === "accessible" ? "original" : "accessible",
                )
              }
              className={RPDF_PILL_BTN}
            >
              <AppIcon
                name={
                  effectiveMode === "accessible" ? "contrast" : "auto_stories"
                }
                size={17}
              />
              <span className="hidden xl:inline whitespace-nowrap">
                النص / التباين
              </span>
            </button>

            <span className="rpdf-divider" aria-hidden="true" />

            <button
              type="button"
              aria-pressed={isFullscreen}
              aria-label={isFullscreen ? "الخروج من ملء الشاشة" : "ملء الشاشة"}
              title={isFullscreen ? "الخروج من ملء الشاشة" : "ملء الشاشة"}
              onClick={toggleFullscreen}
              className={RPDF_TOOL_BTN}
            >
              <AppIcon name="fit_screen" size={19} />
            </button>
          </nav>
        </div>
      </header>

      <div className="flex min-h-0 flex-1 w-full">
        {sidebarOpen ? (
          <ReaderSidebar
            dir={cfg.dir}
            bookTitle={displayTitle}
            pdfDoc={pdfDoc}
            isPdf={isPdf}
            pdfLoading={pdfLoading}
            totalPages={totalPages}
            currentPage={clampedPage}
            pageLabelPrefix={cfg.pagePrefix}
            tocItems={tocItems}
            tocLoading={tocLoading}
            onSelectPage={goToPage}
          />
        ) : null}

        <main
          id="reading-page"
          className={`rpdf-reading-area relative flex-1 min-w-0 flex flex-col items-center gap-gutter-lg py-6 px-6 ${
            fitWidth ? "max-w-none" : "max-w-[860px]"
          }`}
        >
          {searchOpen ? (
            <div
              id="reader-search-bar"
              role="search"
              aria-label="البحث داخل الكتاب"
              className="rpdf-search-card absolute top-3 right-4 z-20 w-[340px] max-w-[calc(100%-2rem)] p-3"
            >
              <div className="flex items-center gap-2">
                <div className="relative min-w-0 flex-1">
                  <AppIcon
                    name="search"
                    size={18}
                    className="rpdf-search-muted pointer-events-none absolute start-3 top-1/2 -translate-y-1/2"
                  />
                  <label htmlFor="reader-search-input" className="sr-only">
                    ابحث داخل الكتاب
                  </label>
                  <input
                    ref={searchInputRef}
                    id="reader-search-input"
                    type="search"
                    dir="auto"
                    value={searchQuery}
                    onChange={handleSearchQueryChange}
                    onKeyDown={handleSearchKeyDown}
                    placeholder="ابحث داخل الكتاب..."
                    className="rpdf-input h-12 w-full ps-10 pe-3 font-body text-body-md"
                  />
                </div>
                <button
                  type="button"
                  aria-label="إغلاق البحث"
                  title="إغلاق البحث"
                  onClick={closeSearch}
                  className={RPDF_TOOL_BTN}
                >
                  <AppIcon name="close" size={18} />
                </button>
              </div>

              <div className="mt-2 flex items-center justify-between gap-2">
                <span
                  id="reader-search-count"
                  className="rpdf-search-count font-mono text-mono-badge whitespace-nowrap px-1"
                  aria-live="polite"
                >
                  {searchStatus}
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    aria-label="النتيجة السابقة"
                    title="النتيجة السابقة"
                    onClick={() => stepSearch(-1)}
                    disabled={searchResults.length === 0}
                    className={RPDF_TOOL_BTN}
                  >
                    <AppIcon name="arrow_upward" size={18} />
                  </button>
                  <button
                    type="button"
                    aria-label="النتيجة التالية"
                    title="النتيجة التالية"
                    onClick={() => stepSearch(1)}
                    disabled={searchResults.length === 0}
                    className={RPDF_TOOL_BTN}
                  >
                    <AppIcon name="arrow_downward" size={18} />
                  </button>
                </div>
              </div>
            </div>
          ) : null}

          {isPdf && pdfError && !pdfDoc ? (
            <div
              role="alert"
              className="rpdf-error-banner w-full max-w-[820px] rounded-md px-gutter-lg py-gutter-md font-body text-body-lg"
            >
              تعذّر فتح ملف PDF الأصلي: {pdfError}. يمكنك التبديل إلى وضع النص
              الميسر إن توفر النص.
            </div>
          ) : null}

          {isPdf && pdfMode === "original" ? (
            <section
              aria-label={`صفحة PDF ${clampedPage} من ${totalPages}`}
              className="flex flex-col gap-gutter-md items-center w-full"
            >
              <div
                ref={canvasWrapRef}
                className="reader-canvas-wrap rpdf-page-sheet rpdf-canvas-sheet w-full flex items-start justify-start"
                style={
                  fitWidth ? { width: "100%", maxWidth: "100%" } : undefined
                }
              >
                {pdfLoading && !pdfDoc ? (
                  <p
                    role="status"
                    className="rpdf-page-muted text-center font-body text-body-lg py-gutter-xl"
                  >
                    جارٍ تحميل صفحات PDF الأصلية...
                  </p>
                ) : null}
                <canvas
                  ref={canvasRef}
                  dir="ltr"
                  role="img"
                  aria-label={`صفحة ${clampedPage} من ${totalPages} من كتاب ${displayTitle}`}
                  className="mx-auto block shrink-0 rounded-sm bg-white"
                  style={{ display: pdfDoc ? "block" : "none" }}
                />
              </div>
              <p role="status" aria-live="polite" className="sr-only">
                {`صفحة ${clampedPage} من ${totalPages}`}
              </p>
            </section>
          ) : (
            <article
              dir={cfg.dir}
              lang={cfg.lang}
              className={`reader-surface rpdf-page-sheet rpdf-text-sheet ${
                contrastPage ? "rpdf-contrast-page" : ""
              } ${cfg.fontClass} ${cfg.alignClass} min-h-[82vh] w-full flex flex-col gap-gutter-lg px-6 sm:px-14 lg:px-20 py-10 sm:py-14`}
            >
              <header className="flex flex-col gap-gutter-md pb-gutter-md border-b">
                <div className="flex items-center justify-between gap-gutter-md">
                  <span className="rpdf-page-muted font-label text-label-md truncate">
                    {displayTitle}
                    {book.author ? ` — ${book.author}` : ""}
                  </span>
                  <span className="rpdf-page-muted font-label text-label-md shrink-0">
                    {chapterTitle}
                  </span>
                </div>
                <h2 className="font-headline text-headline-lg rpdf-page-ink">
                  {chapterTitle}
                </h2>
              </header>

              {textLoading ? (
                <p
                  role="status"
                  className="rpdf-page-muted font-body text-body-lg"
                >
                  {isPdf
                    ? "جارٍ استخراج نص الصفحة..."
                    : "جارٍ تحميل محتوى الكتاب..."}
                </p>
              ) : isPdf ? (
                parsedParagraphs.length > 0 ? (
                  <div className="reader-prose rpdf-reading-copy accessible-mode flex flex-col gap-gutter-lg text-pretty">
                    {parsedParagraphs.map((paragraph, index) => (
                      <p key={`pdf-${clampedPage}-${index}`}>{paragraph}</p>
                    ))}
                  </div>
                ) : (
                  <p className="rpdf-page-muted font-body text-body-lg">
                    لا يوجد نص قابل للقراءة في هذه الصفحة. يمكنك العودة إلى عرض
                    الصفحة الأصلية لرؤية الصورة الكاملة.
                  </p>
                )
              ) : accessibleMode || !sanitizedChapterHtml ? (
                <div
                  className={`reader-prose rpdf-reading-copy ${
                    accessibleMode ? "accessible-mode" : ""
                  } flex flex-col gap-gutter-lg text-pretty`}
                >
                  {parsedParagraphs.map((paragraph, index) => (
                    <p key={`${apiChapter?.id || activeLang}-${index}`}>
                      {paragraph}
                    </p>
                  ))}
                </div>
              ) : (
                <div
                  className="reader-prose rpdf-reading-copy epub-rich text-pretty"
                  dangerouslySetInnerHTML={{ __html: sanitizedChapterHtml }}
                />
              )}

              <footer className="mt-auto pt-gutter-md border-t flex items-center justify-between gap-gutter-md font-label text-label-md rpdf-page-muted">
                <span className="truncate">{book.author || chapterTitle}</span>
                <span className="shrink-0 whitespace-nowrap font-mono text-mono-badge tabular-nums">
                  {clampedPage} / {totalPages}
                </span>
              </footer>
            </article>
          )}

          {!isPdf && contentError && chapters.length === 0 ? (
            <p role="status" className="rpdf-page-muted font-label text-label-md">
              تعذّر تحميل محتوى الكتاب الأصلي — يُعرض نص معاينة مؤقت.
            </p>
          ) : null}

          {!hasRealContent ? (
            <nav
              aria-label="تبديل معاينة لغة الكتاب"
              className="flex flex-wrap items-center justify-center gap-gutter-xs"
            >
              {LANGUAGES.map((language) => {
                const isActive = currentLang === language.key;
                return (
                  <button
                    key={language.key}
                    type="button"
                    data-book-lang={language.key}
                    aria-pressed={isActive}
                    onClick={() => handleLanguageChange(language.key)}
                    className={`rpdf-pill-btn inline-flex items-center justify-center min-h-[48px] px-4 py-2 font-label text-label-md ${
                      language.key === "ar" ? "lang-ar" : "font-ui-latin"
                    }`}
                  >
                    {language.label}
                  </button>
                );
              })}
            </nav>
          ) : null}
        </main>
      </div>

      <p role="status" aria-live="polite" className="sr-only">
        {liveMessage}
      </p>

      <div
        role="progressbar"
        aria-valuenow={percent}
        aria-valuemin="0"
        aria-valuemax="100"
        aria-label={`تقدم القراءة ${percent} بالمئة`}
        className="pointer-events-none fixed inset-x-0 bottom-0 z-20 h-1"
      >
        <div className="rpdf-progress-track h-full w-full overflow-hidden">
          <div
            className="rpdf-progress-fill h-full"
            style={{ width: `${percent}%` }}
          />
        </div>
      </div>
    </div>
  );
}
