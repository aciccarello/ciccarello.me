import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);

/**
 * Custom plugin configuration for trip template helpers
 *
 * @param   {import("@11ty/eleventy/UserConfig").default}  eleventyConfig  Eleventy config object
 *
 * @return  {void}
 */
export default function (eleventyConfig) {
	eleventyConfig.addPassthroughCopy({
		[require.resolve('leaflet').replace(/\/dist\/.*/, '/dist/')]:
			'assets/js/leaflet/',
	});
	eleventyConfig.addCollection('trips', (collectionApi) => {
		const dedupe = (arr) => Array.from(new Set(arr));

		// Implemented as a custom collection rather than computed data
		// because we need to get the related post data as well
		return collectionApi
			.getFilteredByGlob('posts/trips/*.md')
			.map((trip) => {
				const { tags = [], date } = trip.data;
				// Defaults to only looking at that year's content
				// But also accept start/endDate properties to refine
				const startDate = trip.data.postsStartDate
					? new Date(trip.data.postsStartDate)
					: new Date(date.getFullYear(), 0, 1);
				const endDate = trip.data.postsEndDate
					? new Date(trip.data.postsEndDate)
					: new Date(date.getFullYear() + 1, 0, 1);
				const tagsToFind = tags.filter((tag) => tag !== 'travel');
				const relatedPosts = dedupe(
					tagsToFind
						.map((t) => collectionApi.getFilteredByTag(t))
						.flat(),
				).filter(
					(post) =>
						(post.date >= startDate && post.date <= endDate) ||
						post.url == trip.url,
				);
				// Combine the top level trip locations with child posts
				const combinedLocations = relatedPosts
					.map(({ data }) => data.locations ?? [])
					.flat()
					.toSorted((a, b) => a.date - b.date);
				trip.data.locations = combinedLocations;
				trip.data.relatedPosts = relatedPosts;
				relatedPosts.forEach(({ data }) => (data.trip = trip));
				return trip;
			});
	});
	eleventyConfig.addCollection('locations', (collectionApi) => {
		return collectionApi
			.getAll()
			.flatMap((page) =>
				// Travel page sets its locations from this collection
				page.url !== '/travel/' && Array.isArray(page.data.locations)
					? page.data.locations.map((loc) => ({
							...loc,
							page: page,
							trip: page.data.trip,
						}))
					: [],
			)
			.toSorted((a, b) => a.date - b.date);
	});
	eleventyConfig.addFilter('jsonifyLocations', (locationData) =>
		// Used by map include for the client side map rendering
		JSON.stringify(
			locationData.map(
				({ lat, long, title, icon, zoom, date, page, trip }) => ({
					location: [lat, long],
					title: title ?? page?.data?.title ?? trip?.data?.title,
					icon,
					zoom,
					date,
					link: page?.url ?? trip?.url,
				}),
			),
		),
	);
}
