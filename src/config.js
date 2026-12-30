/**
 * PROJECT NOOR — Editable Personal Configuration
 *
 * Customize captions, memory flowers, the love letter, and music settings here.
 * To replace photos: simply overwrite photo-01.jpg ... photo-08.jpg inside:
 *   public/images/girlfriend/
 * Missing photos are gracefully skipped automatically.
 */

export const NOOR_CONFIG = {
  title: '',
  subtitle: '',

  /** Opening screen text */
  opening: {
    headline: 'hey babe',
    line1: '',
    line2: '',
    cta: 'Next',
    scrollHint: 'Scroll slowly',
  },

  /** Scene narrative whispers (minimal, understated, never cluttered) */
  chapters: [
    {
      id: 'opening',
      label: 'Dawn',
      eyebrow: '',
      heading: '',
      caption: '',
    },
    {
      id: 'garden',
      label: 'The Garden',
      eyebrow: '',
      heading: '',
      caption: '',
    },
    {
      id: 'sunrise',
      label: 'The Horizon',
      eyebrow: '',
      heading: '',
      caption: '',
    },
    {
      id: 'memories',
      label: 'Memories',
      eyebrow: '',
      heading: 'Little things',
      caption: 'Touch the softly glowing blossoms.',
    },
    {
      id: 'letter',
      label: 'A Note',
      eyebrow: '',
      heading: '',
      caption: '',
    },
    {
      id: 'finale',
      label: 'Guarvi',
      eyebrow: '',
      heading: 'Guarvi',
      caption: 'I love you.',
      restartLabel: 'Walk the garden again',
    },
  ],

  /**
   * Photo Gallery Manifest
   * Files are loaded automatically from `public/images/girlfriend/`
   * Replace the image files directly — no code changes required.
   */
  photos: {
    basePath: 'images/girlfriend/',
    maxCount: 8,
    filenames: [
      'photo-01.jpg',
      'photo-02.jpg',
      'photo-03.jpg',
      'photo-04.jpg',
      'photo-05.jpg',
      'photo-06.jpg',
      'photo-07.jpg',
      'photo-08.jpg',
    ],
    captions: {
      'photo-01.jpg': 'Soft light in the morning',
      'photo-02.jpg': 'Quiet warmth of a golden meadow',
      'photo-03.jpg': 'Where time slows down for a moment',
      'photo-04.jpg': 'Afterglow over distant hills',
      'photo-05.jpg': 'Gentle details that linger',
      'photo-06.jpg': 'A path that leads somewhere peaceful',
      'photo-07.jpg': 'Stillness when evening arrives',
      'photo-08.jpg': 'Skies painted softly at dusk',
    },
  },

  /**
   * Interactive Memory Garden flowers
   * Each glowing flower in the clearing blooms on click/tap and opens a personal note.
   */
  memories: [
    {
      id: 'smile',
      title: 'The warmth you carry',
      message: 'Your smile makes ordinary days feel special.',
      color: '#f8b9c6',
      glow: '#ffd6a5',
    },
    {
      id: 'unspoken',
      title: 'Quiet moments',
      message: 'Some memories never need photographs.',
      color: '#e8d5f5',
      glow: '#f3e5ff',
    },
    {
      id: 'small-things',
      title: 'Every little detail',
      message: 'Even the smallest moments with you matter.',
      color: '#ffe0c2',
      glow: '#ffecd1',
    },
    {
      id: 'perspective',
      title: 'How you see light',
      message: 'There is something beautiful about the way you see the world.',
      color: '#fff6ea',
      glow: '#ffe6b8',
    },
    {
      id: 'calm',
      title: 'A softer pace',
      message: 'Being reminded of you brings a quiet kind of peace.',
      color: '#f6cad3',
      glow: '#ffdfbe',
    },
    {
      id: 'rare',
      title: 'A quiet wish',
      message: 'You deserve gentle mornings, warm sunlight, and every good thing waiting ahead.',
      color: '#d9c2f0',
      glow: '#ffd782',
      isHidden: true,
    },
  ],

  /**
   * Love Letter Scene — editable, gentle, sincere
   */
  letter: {
    salutation: 'Hey Gaurvi,',
    paragraphs: [
      'I know things aren\'t always perfect, and sometimes we don\'t understand each other the way we should.',
      'But I wanted to make something a little different for you.',
      'A small world filled with flowers, sunsets and little things that reminded me of you.',
      'I hope this makes you smile.',
    ],
    signoff: 'Always wishing you light,',
    signature: '— Kiran',
  },

  /**
   * Background Music
   * Replace `public/audio/background-music.mp3` with your own song anytime.
   * `fallbackSrc` is used automatically when `src` isn't present.
   */
  audio: {
    src: 'audio/background-music.mp3',
    fallbackSrc: 'audio/background-music.m4a',
    defaultVolume: 0.42,
    fadeInDuration: 2.8,
    fadeOutDuration: 1.4,
    trackLabel: 'Garden Ambience',
  },

  /** Color palette shared between 3D shaders and CSS mood transitions */
  palette: {
    dawnSkyTop: '#4a4e7c',
    dawnSkyMid: '#cda0be',
    dawnSkyHorizon: '#fad6cb',
    meadowSkyTop: '#6a96c4',
    meadowSkyMid: '#c2d3e8',
    meadowSkyHorizon: '#fae8e2',
    sunsetSkyTop: '#5c4b7a',
    sunsetSkyMid: '#df9aad',
    sunsetSkyHorizon: '#fbd0b2',
    finaleSkyTop: '#584a7a',
    finaleSkyMid: '#d894a4',
    finaleSkyHorizon: '#fbd0b6',
  },
};
