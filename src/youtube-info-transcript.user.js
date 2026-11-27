// ==UserScript==
// @name         YouTube Info + Timestamped Transcript Copier
// @namespace    wingcat.youtube
// @version      2.3
// @description  Copy YouTube video info or timestamped transcript
// @match        https://www.youtube.com/watch*
// @grant        GM_setClipboard
// @grant        GM.setClipboard
// ==/UserScript==

(function () {
    'use strict';

    if (window.__wingcatYoutubeToolsLoaded) return;
    window.__wingcatYoutubeToolsLoaded = true;

    const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

    async function copyToClipboard(text) {
        if (typeof GM !== 'undefined' && GM.setClipboard) {
            await GM.setClipboard(text);
        } else if (typeof GM_setClipboard !== 'undefined') {
            GM_setClipboard(text, 'text');
        } else {
            await navigator.clipboard.writeText(text);
        }
    }

    function todayYYYYMMDD() {
        const d = new Date();

        return [
            d.getFullYear(),
            String(d.getMonth() + 1).padStart(2, '0'),
            String(d.getDate()).padStart(2, '0')
        ].join('-');
    }

    function cleanYouTubeURL() {
        const url = new URL(location.href);
        const videoId = url.searchParams.get('v');

        return videoId
            ? `https://www.youtube.com/watch?v=${videoId}`
            : location.href;
    }

    function getVideoTitle() {
        return (
            document.querySelector(
                'h1.ytd-watch-metadata yt-formatted-string'
            )?.textContent?.trim()
            ||
            document.querySelector('meta[name="title"]')?.content?.trim()
            ||
            document.title.replace(/\s*-\s*YouTube\s*$/, '').trim()
            ||
            ''
        );
    }

    function getChannelName() {
        return (
            document.querySelector(
                'ytd-watch-metadata ytd-channel-name a'
            )?.textContent?.trim()
            ||
            document.querySelector('#owner-name a')?.textContent?.trim()
            ||
            ''
        );
    }

    function buildInfoBlock() {
        return `date: ${todayYYYYMMDD()}
url: ${cleanYouTubeURL()}
title: ${getVideoTitle()}
channel: ${getChannelName()}
transcript: `;
    }

    function normalize(text) {
        return (text || '')
            .replace(/\s+/g, ' ')
            .trim()
            .toLowerCase();
    }

    function findByText(text, selectors) {
        const needle = normalize(text);

        return [...document.querySelectorAll(selectors)]
            .find(el => normalize(el.textContent).includes(needle));
    }

    // --------------------------------------------------
    // TRANSCRIPT
    // --------------------------------------------------

    function getTranscriptSegments() {
        return [
            ...document.querySelectorAll(
                'transcript-segment-view-model.ytwTranscriptSegmentViewModelHost'
            )
        ];
    }

    function transcriptExists() {
        return getTranscriptSegments().length > 0;
    }

    function extractTranscript() {
        return getTranscriptSegments()
            .map(segment => {
                const timestamp =
                    segment.querySelector(
                        '.ytwTranscriptSegmentViewModelTimestamp'
                    )?.textContent?.trim() || '';

                const text =
                    segment.querySelector(
                        'span.ytAttributedStringHost[role="text"]'
                    )?.textContent?.trim() || '';

                if (!text) return '';

                return timestamp
                    ? `${timestamp} ${text}`
                    : text;
            })
            .filter(Boolean)
            .join('\n');
    }

    async function openTranscriptIfNeeded() {
        if (transcriptExists()) {
            return true;
        }

        const expandButton =
            document.querySelector(
                '#description-inline-expander #expand'
            );

        if (expandButton) {
            expandButton.click();
            await sleep(500);
        }

        const showTranscript =
            findByText(
                'show transcript',
                'button, ytd-button-renderer, yt-button-shape, span, div'
            );

        if (!showTranscript) {
            return false;
        }

        const clickable =
            showTranscript.closest('button')
            ||
            showTranscript.closest('ytd-button-renderer')
            ||
            showTranscript;

        clickable.click();

        for (let i = 0; i < 50; i++) {
            if (transcriptExists()) {
                return true;
            }

            await sleep(200);
        }

        return false;
    }

    async function waitForTranscript() {
        for (let i = 0; i < 50; i++) {
            const transcript = extractTranscript();

            if (transcript.length > 0) {
                return transcript;
            }

            await sleep(200);
        }

        return '';
    }

    // --------------------------------------------------
    // BUTTON ACTIONS
    // --------------------------------------------------

    async function handleCopyInfo() {
        infoButton.textContent = 'Copying...';

        try {
            await copyToClipboard(buildInfoBlock());
            infoButton.textContent = '✓ Video info copied!';
        } catch (err) {
            console.error(err);
            infoButton.textContent = 'Could not copy';
        }

        setTimeout(() => {
            infoButton.textContent = 'Copy video info';
        }, 1500);
    }

    async function handleCopyTranscript() {
        transcriptButton.textContent = 'Opening transcript...';

        try {
            const opened = await openTranscriptIfNeeded();

            if (!opened) {
                transcriptButton.textContent = 'Transcript not found';

                setTimeout(() => {
                    transcriptButton.textContent = 'Copy transcript';
                }, 2500);

                return;
            }

            transcriptButton.textContent = 'Reading transcript...';

            const transcript = await waitForTranscript();

            if (!transcript) {
                transcriptButton.textContent = 'Could not read transcript';

                setTimeout(() => {
                    transcriptButton.textContent = 'Copy transcript';
                }, 2500);

                return;
            }

            await copyToClipboard(transcript);

            transcriptButton.textContent = '✓ Transcript copied!';

        } catch (err) {
            console.error(err);
            transcriptButton.textContent = 'Transcript error';
        }

        setTimeout(() => {
            transcriptButton.textContent = 'Copy transcript';
        }, 1800);
    }

    // --------------------------------------------------
    // UI
    // --------------------------------------------------

    function makeButton(label) {
        const button = document.createElement('button');

        button.textContent = label;

        Object.assign(button.style, {
            width: '100%',
            padding: '10px 14px',
            border: 'none',
            borderRadius: '14px',
            background: '#272727',
            color: 'white',
            fontSize: '14px',
            fontWeight: '500',
            cursor: 'pointer',
            textAlign: 'left'
        });

        button.addEventListener('mouseenter', () => {
            button.style.background = '#3a3a3a';
        });

        button.addEventListener('mouseleave', () => {
            button.style.background = '#272727';
        });

        return button;
    }

    const panel = document.createElement('div');

    Object.assign(panel.style, {
        position: 'fixed',
        right: '20px',
        bottom: '20px',
        zIndex: '999999',
        display: 'flex',
        flexDirection: 'column',
        gap: '8px',
        width: '190px',
        padding: '10px',
        borderRadius: '16px',
        background: 'rgba(18,18,18,0.92)',
        boxShadow: '0 4px 14px rgba(0,0,0,.35)',
        backdropFilter: 'blur(4px)'
    });

    const transcriptButton =
        makeButton('Copy transcript');

    const infoButton =
        makeButton('Copy video info');

    transcriptButton.addEventListener(
        'click',
        handleCopyTranscript
    );

    infoButton.addEventListener(
        'click',
        handleCopyInfo
    );

    panel.appendChild(transcriptButton);
    panel.appendChild(infoButton);

    document.body.appendChild(panel);

})();