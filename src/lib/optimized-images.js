// Only map bundled images with generated WebP equivalents; external URLs and uploads stay unchanged.
const optimized = {
  "/images/fleet/hycross.png": "/images/fleet/hycross.webp",
  "/images/fleet/innova.png": "/images/fleet/innova.webp",
  "/images/fleet/fortuner.png": "/images/fleet/fortuner.webp",
  "/images/fleet/ertiga.png": "/images/fleet/ertiga.webp",
  "/images/fleet/dzire.png": "/images/fleet/dzire.webp",
  "/images/fleet/tempo.png": "/images/fleet/tempo.webp",
  "/images/homepage/hero.png": "/images/homepage/hero.webp",
  "/images/homepage/cab driver waiting to pick client.png": "/images/homepage/cab driver waiting to pick client.webp",
  "/images/services/corporate.png": "/images/services/corporate.webp",
  "/images/services/wedding.png": "/images/services/wedding.webp",
  "/images/services/local.png": "/images/services/local.webp",
  "/images/services/outstation.png": "/images/services/outstation.webp",
  "/images/services/airport.png": "/images/services/airport.webp",
  "/images/services/pilgrimage.png": "/images/services/pilgrimage.webp",
  "/images/testimonials/review-pilgrimage.png": "/images/testimonials/review-pilgrimage.webp",
  "/images/testimonials/review-wedding.png": "/images/testimonials/review-wedding.webp",
  "/images/testimonials/review-airport.png": "/images/testimonials/review-airport.webp",
  "/images/testimonials/review-family.png": "/images/testimonials/review-family.webp",
  "/images/testimonials/review-airport-service.png": "/images/testimonials/review-airport-service.webp",
  "/images/testimonials/review-outstation.png": "/images/testimonials/review-outstation.webp",
  "/images/testimonials/review-roadtrip.png": "/images/testimonials/review-roadtrip.webp",
  "/images/testimonials/review-corporate.png": "/images/testimonials/review-corporate.webp"
};
export function optimizedImage(src) { return optimized[src] || src; }
