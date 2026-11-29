const STOP = new Set(('a an the is are was were be been being to of in on for with and or but not do does did can could should would will may might must i you he she it we they me him her us them my your their our this that these those what which who whom how when where why if then so as at by from into about there here no yes its also such between more most only other some own same than too very just don now').split(' '));

export function tokenize(s) {
  return (s.toLowerCase().match(/[a-z0-9]+/g) || []).filter(t => t.length > 1 && !STOP.has(t));
}
