// الكاتب: Kamal Sroor (https://github.com/kamalsroor1)
// ألوان المعاني، ثابتة في كل اللوحات واللعبتين.
(function (root) {
  const AM = (root.AM = root.AM || {});
  AM.COLORS = {
    plus: '#1f6fd6', minus: '#d9660a', // أزرق = يمين/بنزين/قدام، برتقالي = شمال/فرامل/ورا
    plusLit: '#6fb1ff', minusLit: '#ffa04d', // نفس اللونين على الأسفلت الغامق
    ai: '#ffc21a', player: '#dc2626',
  };
})(globalThis);
