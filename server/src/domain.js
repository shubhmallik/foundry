export function validateQuote(quantity, discount) {
 if(!Number.isSafeInteger(quantity)||quantity<1||quantity>100000) throw new Error('Quantity must be a whole number between 1 and 100,000.');
 if(!Number.isInteger(discount)||discount<0||discount>20) throw new Error('Discount must be a whole number between 0 and 20.');
}
export function quoteTotal(unitPricePaise,quantity,discount){
 validateQuote(quantity,discount);
 if(!Number.isSafeInteger(unitPricePaise)||unitPricePaise<0) throw new Error('Invalid product price.');
 const gross=unitPricePaise*quantity;
 if(!Number.isSafeInteger(gross*100)) throw new Error('Quotation value exceeds supported limit.');
 return Math.round(gross*(100-discount)/100);
}
