// Keep the existing style roots consistent on touch screens. Split mixed rules
// so keyboard focus and pressed states never depend on a mouse being present.
const fineHover = {
  postcssPlugin: "rafla-fine-hover",
  OnceExit(root, { AtRule }) {
    const rules = [];
    root.walkRules(/:hover/, rule => rules.push(rule));
    for (const rule of rules) {
      const normal = rule.selectors
        .map(selector => selector.replace(/:is\(:hover,\s*/g, ":is("))
        .filter(selector => !selector.includes(":hover"));
      const hover = rule.selectors.filter(selector => selector.includes(":hover"));
      const media = new AtRule({ name: "media", params: "(hover: hover) and (pointer: fine)" });
      media.append(rule.clone({ selectors: hover }));
      rule.after(media);
      if (normal.length) rule.selectors = normal;
      else rule.remove();
    }
  },
};

module.exports = {
  plugins: [require("tailwindcss")(), require("autoprefixer")(), fineHover],
};
