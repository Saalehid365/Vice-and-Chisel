// GET /api/reviews: the business's Google rating and latest reviews.
//
// Uses the Google Places API (New), "Place Details". Set two environment
// variables in Netlify (Site configuration > Environment variables):
//   GOOGLE_PLACES_API_KEY  API key with the Places API (New) enabled
//   GOOGLE_PLACE_ID        the business's Place ID
// The key never reaches the browser. Responses are cached on Netlify's CDN for
// 12 hours, so Google is called a couple of times a day at most.

const FIELDS = ['displayName', 'rating', 'userRatingCount', 'googleMapsUri', 'reviews'].join(',');

const json = (body, status, cache) =>
  new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'public, max-age=600',
      'Netlify-CDN-Cache-Control': cache,
    },
  });

export default async () => {
  const key = process.env.GOOGLE_PLACES_API_KEY;
  const placeId = process.env.GOOGLE_PLACE_ID;
  if (!key || !placeId) {
    return json({ error: 'Google reviews are not configured.' }, 503, 'public, max-age=300');
  }

  try {
    const res = await fetch(`https://places.googleapis.com/v1/places/${encodeURIComponent(placeId)}?languageCode=en-GB`, {
      headers: { 'X-Goog-Api-Key': key, 'X-Goog-FieldMask': FIELDS },
    });
    if (!res.ok) {
      console.error('Places API error', res.status, await res.text());
      return json({ error: 'Could not load reviews.' }, 502, 'public, max-age=300');
    }
    const place = await res.json();
    const reviews = (place.reviews || [])
      .filter((r) => (r.text?.text || r.originalText?.text || '').trim())
      .map((r) => ({
        rating: r.rating,
        text: (r.text?.text || r.originalText?.text || '').trim(),
        when: r.relativePublishTimeDescription || '',
        author: r.authorAttribution?.displayName || 'Google user',
        authorUrl: r.authorAttribution?.uri || '',
        photo: r.authorAttribution?.photoUri || '',
        url: r.googleMapsUri || '',
      }));

    return json(
      {
        name: place.displayName?.text || '',
        rating: place.rating ?? null,
        count: place.userRatingCount ?? 0,
        url: place.googleMapsUri || '',
        writeUrl: `https://search.google.com/local/writereview?placeid=${encodeURIComponent(placeId)}`,
        reviews,
      },
      200,
      'public, durable, max-age=43200, stale-while-revalidate=86400',
    );
  } catch (e) {
    console.error('Reviews function failed', e);
    return json({ error: 'Could not load reviews.' }, 502, 'public, max-age=300');
  }
};

export const config = { path: '/api/reviews' };
