/******************
    gemini.js
    スニャイヴ
    2026/12/29
******************/

module.exports = {
    exeChat: exeChat,
    exeFunc: exeFunc,
    exeJson: exeJson
}

const {GoogleGenAI} = require('@google/genai');
const gemini = new GoogleGenAI({apiKey : process.env.GEMINI_APIKEY});

const model = process.env.GEMINI_MODEL;
const max_output_tokens = process.env.GEMINI_MAX_OUTPUT_TOKENS;

// 文章生成
async function generate(text, config){
    try{
        const gemini_res = await gemini.models.generateContent(
            {
                model : model,
                contents : [
                    {
                        role : "user",
                        parts : [{text : text}]
                    }
                ],
                config : {
                    ...config,
                    maxOutputTokens : max_output_tokens
                },
            }
        );

        return gemini_res;

    }catch(e){
        throw new Error(`gemini.js => generate() \n ${e}`);
    }
}

// 応答作成
async function exeChat(text, instruction){
    try{
        const gemini_res = await generate(text,
            {
                systemInstruction : instruction
            }
        );

        return gemini_res;

    }catch(e){
        throw new Error(`gemini.js => exeChat() \n ${e}`);
    }
}

// 関数応答作成
async function exeFunc(text, instruction, functions){
    try{
        const gemini_res = await generate(text,
            {
                tools : [{functionDeclarations : functions}],
                toolConfig : {functionCallingConfig : {mode : "any"}},
                systemInstruction : instruction
            }
        );

        return gemini_res;

    }catch(e){
        throw new Error(`gemini.js => exeFunc() \n ${e}`);
    }
}

// JSON応答作成
async function exeJson(text, schema){
    try{
        const gemini_res = await generate(text,
            {
                responseMimeType : "application/json",
                responseSchema : schema
            }
        );

        return gemini_res;
        
    }catch(e){
        throw new Error(`gemini.js => exeJson() \n ${e}`);
    }
}