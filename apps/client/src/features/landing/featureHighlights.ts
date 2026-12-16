// The recently shipped features the public pages show, in display order.
// Each id has `<id>_tag`, `<id>_title` and `<id>_text` keys in the
// FeatureHighlights namespace, plus the strings its small illustration uses.
export const FEATURE_HIGHLIGHTS = [
  'say_it',
  'action_plan',
  'did_it_help',
  'supply',
  'weather',
  'calendar',
] as const;

export type FeatureHighlightId = typeof FEATURE_HIGHLIGHTS[number];

// Strings each illustration needs beyond tag, title and text.
export const FEATURE_ILLUSTRATION_KEYS: Record<FeatureHighlightId, readonly string[]> = {
  say_it: ['say_it_example', 'say_it_understood', 'say_it_chip_type', 'say_it_chip_pain', 'say_it_chip_med'],
  action_plan: ['action_plan_step1', 'action_plan_step2', 'action_plan_warning'],
  did_it_help: ['did_it_help_question', 'did_it_help_yes', 'did_it_help_partly', 'did_it_help_no'],
  supply: ['supply_left', 'supply_month'],
  weather: ['weather_swing', 'weather_calm'],
  calendar: ['calendar_event', 'calendar_time'],
};
