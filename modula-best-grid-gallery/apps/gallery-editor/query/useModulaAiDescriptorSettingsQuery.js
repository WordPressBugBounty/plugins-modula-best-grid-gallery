import { useQuery } from '@tanstack/react-query';
import apiFetch from '@wordpress/api-fetch';
import { isModulaAiInUse } from 'gallery-shared/utils/modulaAiAvailability';
import { useModulaSettingsEditorConfig } from '../hooks/useModulaSettingsEditorConfig';

/**
 * Whether Modula AI image descriptor settings (configured key + localhost gate).
 *
 * The route checks the key with ai.wpchill.com, so it is asked only while
 * Modula AI is in use, whatever the caller passes. Otherwise, and until it
 * answers, the data is what the page was sent: not configured, and whether
 * this is a local site.
 *
 * @param {{ enabled?: boolean }} [options]
 * @return {import('@tanstack/react-query').UseQueryResult<{
 *   aiConfigured: boolean,
 *   unavailableOnLocalhost: boolean,
 * }>} The query; its data is always set unless the route fails.
 */
export function useModulaAiDescriptorSettingsQuery(options = {}) {
	const { enabled = true } = options;
	const { modulaAi } = useModulaSettingsEditorConfig();
	return useQuery({
		queryKey: ['modula-ai-image-descriptor', 'ai-settings'],
		enabled: enabled && isModulaAiInUse(modulaAi),
		placeholderData: {
			unavailable_on_localhost: modulaAi?.unavailableOnLocalhost,
			readonly: { valid_key: false },
		},
		queryFn: () =>
			apiFetch({
				path: '/modula-ai-image-descriptor/v1/ai-settings',
				method: 'GET',
			}),
		select: (r) => ({
			aiConfigured: Boolean(r?.readonly?.valid_key),
			unavailableOnLocalhost: Boolean(r?.unavailable_on_localhost),
		}),
	});
}
