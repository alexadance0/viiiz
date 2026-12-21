declare module 'hyphen/ru/index.js' {
  function hyphenateSync(text: string, options?: { hyphenChar?: string; minWordLength?: number }): string
  const russian: { hyphenateSync: typeof hyphenateSync }
  export default russian
}
