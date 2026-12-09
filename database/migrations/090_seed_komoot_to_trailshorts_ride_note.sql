-- Publish a practical guide for planning in Komoot and creating a TrailShorts overview.
INSERT INTO ride_notes (
  slug,
  title,
  excerpt,
  content,
  cover_image_url,
  category,
  status,
  published_at
)
VALUES (
  'komoot-route-to-trailshorts-ride-overview',
  'Komoot to TrailShorts: Make a Simple Ride Overview',
  'Plan a route in Komoot, download its GPX file, and use TrailShorts to make a visual ride overview.',
  $$Want to show someone the route you plan to ride? Follow these three simple steps.

1. Plan your route in Komoot:
Open [Komoot](https://www.komoot.com/plan), start a new route, and choose mountain biking. Click the map to set your start and finish. Add points along the way to guide the route, then save it. Komoot's [route-planning guide](https://support.komoot.com/hc/en-us/articles/10194270667034-Plan-routes-on-the-website) has pictures and more help.

2. Download the GPX:
Open your saved route in Komoot and choose Download GPX. The file will usually be in your Downloads folder. See Komoot's [GPX export guide](https://support.komoot.com/hc/en-us/articles/10115477099674-Export-and-import-Routes-and-Activities) if you need help.

3. Make your ride overview:
Go to [TrailShorts](https://trailshorts.xyz), choose its GPX or route-file upload option, and select the file you downloaded. Follow the on-screen steps to preview and export your overview. If you do not see a GPX upload option, open the extra details below: the extension and website may support different ways to add a route.

[[details:Extra help: route checks, TrailShorts, and file problems]]
TrailShorts' [browser extension listing](https://chromewebstore.google.com/detail/trailshorts-3d-shorts-pos/mmfcjlgoigkfplkoflbcdafigjclmmgk) currently describes support for tracks recorded on Strava. A Komoot GPX may not work through the Strava extension button. Use a direct GPX upload on the TrailShorts website if that option is available in your version. If it is not, the Komoot file workflow may not be supported there yet.

Before you share or ride a route in Nepal, check that it is open and allowed, and ask a local rider if you are unsure. Komoot's route line is a plan; it does not confirm current trail conditions.

If TrailShorts rejects the file, make sure it ends in .gpx and try downloading it again from the saved Komoot route. A planned route shows where you intend to ride; it does not include actual ride time, speed, or heart-rate data. You can check TrailShorts' current support information if the upload still fails.
[[/details]]$$,
  NULL,
  'ride_note',
  'published',
  NOW()
)
ON CONFLICT (slug) DO UPDATE SET
  title = EXCLUDED.title,
  excerpt = EXCLUDED.excerpt,
  content = EXCLUDED.content,
  cover_image_url = COALESCE(EXCLUDED.cover_image_url, ride_notes.cover_image_url),
  category = EXCLUDED.category,
  status = CASE
    WHEN ride_notes.status = 'published' THEN ride_notes.status
    ELSE EXCLUDED.status
  END,
  published_at = COALESCE(ride_notes.published_at, EXCLUDED.published_at),
  updated_at = NOW();
