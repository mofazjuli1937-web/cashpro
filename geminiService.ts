
import { GoogleGenAI, Type } from "@google/genai";

const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });

export const parseUnstructuredTransaction = async (userInput: string, shops: string[], categories: string[]) => {
  const shopList = shops.length > 0 ? shops.join(', ') : 'যেকোনো একটি';
  const catList = categories.length > 0 ? categories.join(', ') : 'বিক্রি বা খরচ';

  const systemInstruction = `
আপনি একজন সিনিয়র বিজনেস একাউন্ট্যান্ট। আপনার কাজ হলো অগোছালো টেক্সট থেকে লেনদেনের হিসাব বের করা।

নিয়মাবলী:
১. তারিখ: আজকের তারিখ (${new Date().toLocaleDateString('en-GB')}) ব্যবহার করুন যদি উল্লেখ না থাকে।
২. দোকান: শুধুমাত্র এই তালিকা থেকে নাম নিন: [${shopList}]। যদি তালিকার সাথে না মিলে তবে তালিকার প্রথম নামটি নিন।
৩. ক্যাটাগরি: এই তালিকা থেকে বেছে নিন: [${catList}]।
৪. টাইপ: 'বিক্রি' বা 'জমা' হলে INCOME, 'খরচ' বা 'পেমেন্ট' হলে EXPENSE।
৫. আউটপুট অবশ্যই JSON হতে হবে।

আউটপুট ফরম্যাট:
{
  "transactions": [
    {
      "date": "YYYY-MM-DD",
      "shop_name": "সঠিক দোকানের নাম",
      "category": "সঠিক ক্যাটাগরি",
      "voucher_number": "ভাউচার নম্বর বা N/A",
      "type": "INCOME" | "EXPENSE",
      "amount": number,
      "description": "বিস্তারিত বিবরণ"
    }
  ]
}
`;

  try {
    const response = await ai.models.generateContent({
      model: 'gemini-3-flash-preview',
      contents: userInput,
      config: {
        systemInstruction: systemInstruction,
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            transactions: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  date: { type: Type.STRING },
                  shop_name: { type: Type.STRING },
                  category: { type: Type.STRING },
                  voucher_number: { type: Type.STRING },
                  type: { type: Type.STRING },
                  amount: { type: Type.NUMBER },
                  description: { type: Type.STRING }
                },
                required: ['date', 'shop_name', 'type', 'amount', 'category']
              }
            }
          }
        }
      }
    });

    const result = JSON.parse(response.text || '{}');
    return result.transactions || [];
  } catch (error) {
    console.error("Gemini Parsing Error:", error);
    return null;
  }
};
