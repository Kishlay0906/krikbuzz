INSERT INTO commentary_templates (
  event_key,
  variant,
  provider
)
SELECT e.key, v.id, 'groq'
FROM (
  VALUES
    ('v1:none:0:0:0:false:true'),
    ('v1:none:1:0:1:false:true'),
    ('v1:none:2:0:2:false:true'),
    ('v1:none:3:0:3:false:true'),
    ('v1:none:4:0:4:false:true'),
    ('v1:none:6:0:6:false:true'),
    ('v1:none:0:0:0:true:true'),
    ('v1:wide:0:1:1:false:false'),
    ('v1:noBall:0:1:1:false:false'),
    ('v1:bye:0:1:1:false:true'),
    ('v1:legBye:0:1:1:false:true')
) AS e(key)

CROSS JOIN generate_series(0, 3) AS v(id)

ON CONFLICT (event_key, variant)
DO NOTHING;