package importer

import "slices"

// vocab is how an export names things: the words that map its free text onto
// the episode fields. All words are lower case and match as substrings.
type vocab struct {
	symptoms, triggers, painTypes  []keyword
	headache, migraine             []string
	left, right, back, front, none []string
	// unknownPlaceIsOther keeps positions no word matches as OTHER, instead
	// of reading them as the whole head.
	unknownPlaceIsOther bool
}

var englishVocab = vocab{
	symptoms:  symptomWords,
	triggers:  triggerWords,
	painTypes: painTypeWords,
	headache:  []string{"headache"},
	migraine:  []string{"migraine"},
	left:      []string{"left"},
	right:     []string{"right"},
	back:      []string{"back of head", "occipit"},
	front:     []string{"forehead", "front"},
	none:      []string{"no medication"},
}

// anyVocab reads exports in the languages of the app: es, de, fr, it, pt, pl
// and uk next to English. What no word matches is kept as text.
var anyVocab = vocab{
	symptoms: merge(symptomWords, []keyword{
		{"NAUSEA", []string{"náusea", "übel", "nausée", "nudności", "mdłości", "enjoo", "нудот"}},
		{"VOMITING", []string{"vómito", "vômito", "erbrech", "vomissement", "wymiot", "блюв"}},
		{"PHOTOPHOBIA", []string{"a la luz", "lichtempfind", "lichtscheu", "à la lumière", "alla luce", "à luz", "światł", "світл", "fotofob"}},
		{"PHONOPHOBIA", []string{"ruido", "al sonido", "geräusch", "lärm", "au bruit", "au son", "rumor", "suono", "suoni", "ruído", "ao som", "dźwięk", "hałas", "звук", "шум", "fonofob"}},
		{"AURA", []string{"аура"}},
		{"DIZZINESS", []string{"mareo", "vértigo", "schwindel", "vertige", "étourdissement", "capogir", "vertigin", "tontura", "zawrot", "запаморо"}},
		{"NECK_PAIN", []string{"cuello", "nacken", "cou ", "cervical", "collo", "pescoço", "szyi", "karku", "шиї"}},
	}),
	triggers: merge(triggerWords, []keyword{
		{"STRESS", []string{"estrés", "ansiedad", "angst", "anxiété", "ansia", "estresse", "ansiedade", "stres", "lęk", "стрес", "тривог"}},
		{"SLEEP_ISSUE", []string{"sueño", "dormir", "cansancio", "fatiga", "schlaf", "müdig", "sommeil", "sonno", "stanchezza", "sono", "cansaço", "snu", "zmęcz", "недосип", "сну", "втом"}},
		{"SKIPPED_MEAL", []string{"comida omitida", "saltarse", "hambre", "ayuno", "ausgelassene mahlzeit", "hunger", "repas sauté", "faim", "pasto saltato", "digiuno", "refeição pulada", "fome", "jejum", "pominięty posiłek", "głód", "пропущен", "голод"}},
		{"DEHYDRATION", []string{"deshidrat", "dehydrier", "déshydrat", "disidrat", "desidrat", "odwodn", "зневодн"}},
		{"CAFFEINE", []string{"cafeína", "café", "koffein", "kaffee", "caféine", "caffè", "caffeina", "kofein", "kawa", "кофеїн", "кава"}},
		{"ALCOHOL", []string{"vino", "cerveza", "alkohol", "rotwein", "weißwein", "bier", "alcool", "álcool", "vinho", "cerveja", "wino", "piwo", "алкогол", "вино", "пиво"}},
		{"HORMONES", []string{"regla", "ovulación", "periode", "eisprung", "règles", "ciclo", "mestrua", "ormon", "miesiącz", "okres", "менстру", "місячн", "гормон"}},
		{"SCREEN_TIME", []string{"pantalla", "bildschirm", "écran", "schermo", "tela", "ekran", "екран"}},
		{"WEATHER", []string{"clima", "tiempo atmosférico", "presión", "calor", "tormenta", "wetter", "luftdruck", "hitze", "météo", "chaleur", "orage", "meteo", "caldo", "pressão", "pogod", "ciśnien", "upał", "погод", "тиск", "спек"}},
		{"EXERCISE", []string{"ejercicio", "actividad física", "körperliche", "exercice", "activité physique", "esercizio", "attività fisica", "exercício", "atividade física", "wysiłek", "ćwicz", "фізичн", "вправ"}},
		{"FOOD", []string{"alimento", "comida", "queso", "schokolade", "käse", "nourriture", "aliment", "chocolat", "fromage", "cibo", "cioccolat", "formaggio", "queijo", "jedzeni", "czekolad", "їжа", "шоколад"}},
	}),
	painTypes: merge(painTypeWords, []keyword{
		{"THROBBING", []string{"pulsátil", "palpitante", "pulsier", "pochend", "pulsatile", "lancinant", "pulsante", "latejante", "pulsując", "пульсу"}},
		{"STABBING", []string{"punzante", "stechend", "coup de poignard", "trafittiv", "pontada", "kłując", "колюч"}},
		{"PRESSURE", []string{"opresiv", "drückend", "oppressi", "opressiv", "uciskow", "ściskając", "стискаюч", "давлюч"}},
		{"BURNING", []string{"ardor", "ardiente", "quemante", "brennend", "brûlure", "brûlant", "bruciante", "bruciore", "queimação", "piekąc", "пекуч"}},
	}),
	headache:            []string{"headache", "cefalea", "dolor de cabeza", "kopfschmerz", "céphal", "mal de tête", "mal di testa", "cefaleia", "dor de cabeça", "ból głowy", "головн"},
	migraine:            []string{"migr", "enxaqueca", "emicrania", "мігр"},
	left:                []string{"left", "izquierd", "link", "gauche", "sinistr", "esquerd", "lew", "лів"},
	right:               []string{"right", "derech", "recht", "droit", "destr", "direit", "praw", "прав"},
	back:                []string{"back of head", "occip", "nuca", "parte posterior", "parte de atrás", "hinterkopf", "arrière", "nuque", "retro", "parte de trás", "tył", "potylic", "потилиц"},
	front:               []string{"forehead", "front", "frente", "stirn", "czoł", "лоб", "чол"},
	none:                []string{"no medication", "sin medic", "keine medikament", "aucun médicament", "nessun farmaco", "sem medica", "brak leków", "без ліків"},
	unknownPlaceIsOther: true,
}

// painTypeWords are looked up in this order.
var painTypeWords = []keyword{
	{"THROBBING", []string{"throbbing", "pulsating"}},
	{"STABBING", []string{"stabbing"}},
	{"PRESSURE", []string{"pressing", "pressure pain", "tight"}},
	{"BURNING", []string{"burning"}},
}

// merge puts the words of extra behind those of base, code by code.
func merge(base, extra []keyword) []keyword {
	out := make([]keyword, 0, len(base))
	for _, b := range base {
		words := slices.Clone(b.words)
		for _, e := range extra {
			if e.code == b.code {
				words = append(words, e.words...)
			}
		}
		out = append(out, keyword{b.code, words})
	}
	return out
}
