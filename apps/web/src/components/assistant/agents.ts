/**
 * The two ElevenLabs voice agents. Each one shows only when its id is set when the app is built
 * (VITE_ELEVENLABS_SITE_AGENT_ID and VITE_ELEVENLABS_APP_AGENT_ID, see apps/web/.env.example).
 * The ids are not secret: the agents only answer pages served from the addresses allowed on ElevenLabs.
 */
import audioConcatProcessor from '@elevenlabs/client/worklets/audioConcatProcessor.js?url&no-inline';
import rawAudioProcessor from '@elevenlabs/client/worklets/rawAudioProcessor.js?url&no-inline';

/** The guide on the public homepage. */
export const SITE_AGENT_ID: string = import.meta.env.VITE_ELEVENLABS_SITE_AGENT_ID ?? '';
/** The helper inside the app, which reads the company's figures. */
export const APP_AGENT_ID: string = import.meta.env.VITE_ELEVENLABS_APP_AGENT_ID ?? '';

/** The audio worklets come from our own server, so the page needs no blob: scripts. */
export const WORKLETS = { rawAudioProcessor, audioConcatProcessor };
