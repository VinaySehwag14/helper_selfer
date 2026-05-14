const FILLER_PATTERNS = [
    /\b(um+|uh+|uhh+|hmm+|hm+|ah+|ahh+|oh+|ohh+|er+|err+)\b/gi,
    /\b(haan|haa|hmm+|acha|okay|ok)\b/gi,
    /\b(like|you know|i mean|so+|well)\b/gi,
    /\b(yeah|yep|yup|nah|mhm|uh-huh)\b/gi,
];

const SPEAKER_PATTERN = /\[(Interviewer|Candidate|Speaker\s+\d+)\]:\s*([\s\S]*?)(?=\[(?:Interviewer|Candidate|Speaker\s+\d+)\]:|$)/gi;

function stripFillerWords(text) {
    if (!text) return '';

    const cleanedLines = text
        .split('\n')
        .map(line => {
            let cleanedLine = line;

            for (const pattern of FILLER_PATTERNS) {
                cleanedLine = cleanedLine.replace(pattern, ' ');
            }

            return cleanedLine.replace(/[ \t]+/g, ' ').trim();
        })
        .filter(Boolean);

    return cleanedLines.join('\n').trim();
}

function normalizeTranscriptLine(speaker, text) {
    const cleanedText = text.replace(/\s+/g, ' ').trim();
    return cleanedText ? `[${speaker}]: ${cleanedText}` : '';
}

function getSpeakerLabel(result, audioMode = 'speaker_only') {
    if (audioMode === 'speaker_only') return 'Interviewer';
    if (audioMode === 'mic_only') return 'Candidate';

    const rawSpeakerId = result.speakerId ?? result.speakerTag;
    if (rawSpeakerId === undefined || rawSpeakerId === null) {
        return 'Interviewer';
    }

    if (rawSpeakerId === 1) return 'Interviewer';
    if (rawSpeakerId === 2) return 'Candidate';

    return `Speaker ${rawSpeakerId}`;
}

function formatSpeakerResults(results, audioMode = 'speaker_only') {
    return results
        .map(result => normalizeTranscriptLine(getSpeakerLabel(result, audioMode), result.transcript || ''))
        .filter(Boolean)
        .join('\n')
        .trim();
}

function parseSpeakerTurns(transcript) {
    const turns = [];
    let match;

    while ((match = SPEAKER_PATTERN.exec(transcript)) !== null) {
        const speaker = match[1];
        const text = match[2].replace(/\s+/g, ' ').trim();

        if (!text) continue;

        turns.push({
            index: turns.length,
            speaker,
            text,
        });
    }

    return turns;
}

function isMeaningfulTurn(turn) {
    const sanitized = turn.text.replace(/[^\p{L}\p{N}]/gu, '');
    return sanitized.length >= 3;
}

function buildResponseTranscript(transcript, options = {}) {
    const { profile = 'interview' } = options;
    const cleanedTranscript = stripFillerWords(transcript);

    if (!cleanedTranscript) return '';
    if (profile !== 'interview') return cleanedTranscript;

    const turns = parseSpeakerTurns(cleanedTranscript).filter(isMeaningfulTurn);

    if (turns.length === 0) {
        return cleanedTranscript;
    }

    const lastInterviewerTurn = [...turns].reverse().find(turn => turn.speaker === 'Interviewer');

    if (!lastInterviewerTurn) {
        return turns.slice(-2).map(turn => normalizeTranscriptLine(turn.speaker, turn.text)).join('\n');
    }

    return turns
        .filter(turn => turn.index <= lastInterviewerTurn.index)
        .slice(-3)
        .map(turn => normalizeTranscriptLine(turn.speaker, turn.text))
        .join('\n');
}

function isCandidateOnlyTranscript(transcript, options = {}) {
    const { profile = 'interview' } = options;
    if (profile !== 'interview') return false;

    const cleanedTranscript = stripFillerWords(transcript);
    if (!cleanedTranscript) return false;

    const turns = parseSpeakerTurns(cleanedTranscript).filter(isMeaningfulTurn);
    return turns.length > 0 && turns.every(turn => turn.speaker === 'Candidate');
}

module.exports = {
    buildResponseTranscript,
    formatSpeakerResults,
    getSpeakerLabel,
    isCandidateOnlyTranscript,
    parseSpeakerTurns,
    stripFillerWords,
};
