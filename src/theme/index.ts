/**
 * Liquid Glass Monochrome Design System
 * Bold contrast, liquid glass aesthetics, playful geometric shapes,
 * high-gloss reflections, pure black and pure white palette.
 */
export const theme = {
  colors: {
    black: '#000000',
    pureWhite: '#FFFFFF',
    offWhite: '#F4F5F7',
    
    // Liquid Glass Transparencies
    glassDark: 'rgba(12, 14, 18, 0.72)',
    glassLight: 'rgba(255, 255, 255, 0.08)',
    glassBorder: 'rgba(255, 255, 255, 0.18)',
    glassGlossTop: 'rgba(255, 255, 255, 0.28)',
    
    // Text
    textPrimary: '#FFFFFF',
    textSecondary: 'rgba(255, 255, 255, 0.65)',
    textMuted: 'rgba(255, 255, 255, 0.4)',
  },
  shadows: {
    liquidPill: {
      shadowColor: '#000000',
      shadowOffset: { width: 0, height: 10 },
      shadowOpacity: 0.45,
      shadowRadius: 20,
      elevation: 8,
    },
    glossBtn: {
      shadowColor: '#FFFFFF',
      shadowOffset: { width: 0, height: 6 },
      shadowOpacity: 0.16,
      shadowRadius: 14,
      elevation: 6,
    }
  }
};
