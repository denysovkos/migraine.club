// The static pieces of the clinician report template. A key in double braces is replaced by
// that text of packages/locales/clinicianReport in the report's language.

package reports

var apptPieces = []string{
	"\n      <section class=\"section appt-hero\">\n        <div class=\"appt-pill\">{{appt_pill}}</div>\n        <p class=\"appt-kicker\">{{appt_kicker}}</p>\n        <h2 class=\"appt-title\">",
	"</h2>\n        <p class=\"appt-subtitle\">{{appt_subtitle}}</p>\n\n        <div class=\"appt-identity-grid\">\n          <div class=\"appt-card\"><label>{{patient}}</label><div class=\"appt-card-value\">",
	"</div></div>\n          <div class=\"appt-card\"><label>{{appt_date}}</label><div class=\"appt-card-value\">",
	"</div></div>\n          <div class=\"appt-card\"><label>{{appt_clinician}}</label><div class=\"appt-card-value\">",
	"</div></div>\n          <div class=\"appt-card\"><label>{{appt_window}}</label><div class=\"appt-card-value\">",
	"</div></div>\n        </div>\n      </section>\n\n      <section class=\"section appt-section\">\n        <h2>{{appt_snapshot}}</h2>\n        <div class=\"appt-metrics-grid\">\n          <div class=\"appt-card\"><label>{{appt_migraine_days}}</label><div class=\"appt-metric-value\">",
	"</div><p class=\"appt-card-note\">",
	"</p></div>\n          <div class=\"appt-card\"><label>{{appt_headache_days}}</label><div class=\"appt-metric-value\">",
	"</div><p class=\"appt-card-note\">",
	"</p></div>\n          <div class=\"appt-card\"><label>{{acute_medication_days}}</label><div class=\"appt-metric-value\">",
	"</div><p class=\"appt-card-note\">{{appt_acute_hint}}</p></div>\n          <div class=\"appt-card\"><label>{{appt_tracking}}</label><div class=\"appt-metric-value\">",
	"</div><p class=\"appt-card-note\">",
	"</p></div>\n        </div>\n      </section>\n\n      <section class=\"section appt-section\">\n        <div class=\"appt-detail-grid\">\n          <article class=\"appt-card\">\n            <h3>{{appt_why_title}}</h3>\n            <p class=\"appt-card-note\">{{appt_why_intro}}</p>\n            ",
	"\n            ",
	"\n          </article>\n\n          <article class=\"appt-card\">\n            <h3>{{appt_questions_title}}</h3>\n            <p class=\"appt-card-note\">{{appt_questions_intro}}</p>\n            ",
	"\n          </article>\n\n          <article class=\"appt-card\">\n            <h3>{{appt_changed_title}}</h3>\n            <p class=\"appt-card-note\">{{appt_changed_intro}}</p>\n            ",
	"\n          </article>\n\n          <article class=\"appt-card\">\n            <h3>{{appt_supporting_title}}</h3>\n            <p class=\"appt-card-note\">{{appt_supporting_intro}}</p>\n            <p><strong>{{preventives}}:</strong> ",
	"</p>\n            <p><strong>{{appt_questionnaires}}:</strong> ",
	"</p>\n            <p><strong>{{appt_personal_notes}}:</strong> ",
	"</p>\n          </article>\n\n          <article class=\"appt-card\">\n            <h3>{{appt_prompts_title}}</h3>\n            <p class=\"appt-card-note\">{{appt_prompts_intro}}</p>\n            ",
	"\n          </article>\n        </div>\n      </section>\n    ",
}

var coverPieces = []string{
	"\n        <p><strong>",
	"</strong></p>\n        <p>{{range}}: ",
	"</p>\n        <p>",
	"</p>\n        <p>{{timezone}}: ",
	"</p>\n      ",
}

var summaryPieces = []string{
	"\n        <div class=\"grid\">\n          <div><label>{{tracked_days_quality}}</label><div>",
	"</div></div>\n          <div><label>{{migraine_days_period}}</label><div>",
	"</div></div>\n          <div><label>{{headache_days_period}}</label><div>",
	"</div></div>\n          <div><label>{{migraine_days_month}}</label><div>",
	"</div></div>\n          <div><label>{{headache_days_month}}</label><div>",
	"</div></div>\n          <div><label>{{acute_medication_days}}</label><div>",
	"</div></div>\n        </div>\n        <p>{{headache_days_note}}</p>\n        <p><strong>",
	":</strong> ",
	"</p>\n        <div class=\"grid\">\n          <div><label>HIT-6</label><div>",
	"</div></div>\n          <div><label>MIDAS</label><div>",
	"</div></div>\n          <div><label>MSQ</label><div>",
	"</div></div>\n        </div>\n        <p><strong>{{current_preventives}}:</strong> ",
	"</p>\n        <p><strong>{{top_acute_meds}}:</strong> ",
	"</p>\n      ",
}

var trendsPieces = []string{
	"\n        <table>\n          <thead><tr><th>{{week_start}}</th><th>{{attack_starts}}</th></tr></thead>\n          <tbody>\n            ",
	"\n          </tbody>\n        </table>\n      ",
}

var attackPagePieces = []string{
	"\n          <h3>",
	"</h3>\n          <table>\n            <thead>\n              <tr><th>{{col_date}}</th><th>{{col_duration}}</th><th>{{col_severity}}</th><th>{{col_symptoms}}</th><th>{{col_acute_meds}}</th><th>{{col_impact}}</th></tr>\n            </thead>\n            <tbody>\n              ",
	"\n            </tbody>\n          </table>\n        ",
}

var attackRowPieces = []string{
	"\n                <tr>\n                  <td>",
	"</td>\n                  <td>",
	"</td>\n                  <td>",
	"</td>\n                  <td>",
	"</td>\n                  <td>",
	"</td>\n                  <td>",
	"</td>\n                </tr>\n              ",
}

var medicationsPieces = []string{
	"\n        <p><strong>{{current_preventive_medications}}</strong></p>\n        <ul>",
	"</ul>\n        <p><strong>{{top_acute_meds_days}}</strong></p>\n        <ul>",
	"</ul>\n      ",
}

var diaryPieces = []string{
	"\n        <table>\n          <thead><tr><th>{{col_date}}</th><th>{{day_type}}</th><th>{{col_impact}}</th></tr></thead>\n          <tbody>\n            ",
	"\n          </tbody>\n        </table>\n      ",
}

var insightsPieces = []string{
	"\n        <ul>\n          <li>",
	"</li>\n          <li>{{moh_guardrail}}: ",
	"</li>\n          <li>{{acute_medication_days}}: ",
	"</li>\n        </ul>\n      ",
}

var cyclePieces = []string{
	"\n        <p>",
	"</p>\n        ",
	"\n        <h3>{{relative_frequency}}</h3>\n        <table>\n          <thead><tr><th>{{relative_day}}</th><th>{{count}}</th></tr></thead>\n          <tbody>\n            ",
	"\n          </tbody>\n        </table>\n        <h3>{{timeline_90}}</h3>\n        <table>\n          <thead><tr><th>{{col_date}}</th><th>{{bleeding}}</th><th>{{migraine}}</th></tr></thead>\n          <tbody>\n            ",
	"\n          </tbody>\n        </table>\n      ",
}

var documentPieces = []string{
	"\n<!doctype html>\n<html lang=\"",
	"\">\n  <head>\n    <meta charset=\"utf-8\" />\n    <meta name=\"viewport\" content=\"width=device-width, initial-scale=1\" />\n    <title>",
	"</title>\n    <style>\n      body { font-family: -apple-system, BlinkMacSystemFont, Segoe UI, Roboto, Arial, sans-serif; color: #111; margin: 0; }\n      .wrap { max-width: 900px; margin: 0 auto; padding: 16px; }\n      .section { border: 1px solid #ddd; border-radius: 8px; padding: 12px; margin-bottom: 12px; break-inside: avoid; }\n      h1, h2, h3 { margin: 0 0 8px; }\n      h1 { font-size: 20px; }\n      h2 { font-size: 16px; }\n      h3 { font-size: 14px; margin-top: 10px; }\n      table { width: 100%; border-collapse: collapse; font-size: 12px; }\n      th, td { border: 1px solid #ddd; padding: 6px; text-align: left; vertical-align: top; }\n      .grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; margin: 8px 0; }\n      label { color: #666; font-size: 11px; display: block; }\n      .footer { margin-top: 12px; font-size: 11px; color: #666; }\n      .appt-hero { background: linear-gradient(180deg, #fff7ef 0%, #fffdfb 100%); border-color: #f2d4bc; }\n      .appt-pill { display: inline-block; margin-bottom: 8px; padding: 4px 10px; border-radius: 999px; background: #fde7d6; color: #8a4b21; font-size: 11px; font-weight: 700; letter-spacing: 0.08em; text-transform: uppercase; }\n      .appt-kicker { margin: 0 0 4px; color: #8a4b21; font-size: 12px; font-weight: 600; }\n      .appt-title { font-size: 24px; margin-bottom: 6px; }\n      .appt-subtitle { margin: 0 0 12px; color: #5f4b3f; line-height: 1.5; }\n      .appt-section { background: #fffdfa; border-color: #ecd9ca; }\n      .appt-identity-grid, .appt-metrics-grid, .appt-detail-grid { display: grid; gap: 10px; }\n      .appt-identity-grid, .appt-metrics-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }\n      .appt-detail-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }\n      .appt-card { border: 1px solid #eddccc; border-radius: 12px; background: #ffffff; padding: 12px; box-shadow: 0 1px 0 rgba(140, 98, 65, 0.04); }\n      .appt-card-value, .appt-metric-value { font-size: 18px; font-weight: 700; color: #1f2937; }\n      .appt-metric-value { font-size: 24px; margin: 4px 0; }\n      .appt-card-note { margin: 0; color: #6b5b50; font-size: 12px; line-height: 1.45; }\n      .appt-list { margin: 8px 0 0 18px; padding: 0; }\n      .appt-list li { margin-bottom: 6px; }\n      .appt-empty { color: #6b7280; }\n      @media (max-width: 640px) {\n        .appt-identity-grid, .appt-metrics-grid, .appt-detail-grid, .grid { grid-template-columns: 1fr; }\n      }\n      @media print {\n        .section { page-break-inside: avoid; }\n      }\n    </style>\n  </head>\n  <body>\n    <div class=\"wrap\">\n      <h1>",
	"</h1>\n      <p>{{range}}: ",
	"</p>\n      ",
	"\n      ",
	"\n      <div class=\"footer\">\n        ",
	"<br/>\n        {{timezone}}: ",
	"<br/>\n        ",
	"\n      </div>\n    </div>\n  </body>\n</html>\n",
}
