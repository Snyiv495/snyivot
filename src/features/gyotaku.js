/*****************
    gyotaku.js
    スニャイヴ
    2026/12/20
*****************/

module.exports = {
    createQuote : createQuote
}

const {createCanvas, loadImage, registerFont} = require("canvas");
const twemoji = require("@twemoji/api");

registerFont("./assets/NotoSansJP-Regular.ttf", {family : "Noto Sans JP"});

// 文章記述
async function writeSentence(ctx, sentence, bubble){
    /*
        カスタム絵文字の形式
            <:custom_emoji_name:unique_number>      <= (png)
            <a:custom_emoji_name:unique_number>     <= animation(gif)
        正規表現
            /<a?:\w+:(\d+)>|(\p{Extended_Pictographic}\uFE0F?(?:\u200D\p{Extended_Pictographic}\uFE0F?)*)|([\s\S])/gu;
            カスタム絵文字 or Unicode絵文字 or 任意の1文字
        array[0] : <:xxx:000>   or Unicode絵文字    or x
        array[1] : 000          or undefind         or undefined
        array[2] : undefined    or Unicode絵文字    or undefined
        array[3] : undefined    or undefined        or x
    */
    try{
        if(!sentence) return;
        
        const font_size = bubble.font_size;
        const emoji_regex = /<a?:\w+:(\d+)>|(\p{Extended_Pictographic}\uFE0F?(?:\u200D\p{Extended_Pictographic}\uFE0F?)*)|([\s\S])/gu;

        let lines_info = [];
        let current_line = [];
        let current_width = 0;
        let match = null;

        // 各行の作成
        ctx.font = `${font_size}px "Noto Sans JP, sans-serif"`;
        while((match = emoji_regex.exec(sentence)) !== null){
            let char_width = font_size;

            // 普通の文字なら幅計算
            if(match[3]) char_width = ctx.measureText(match[3]).width;

            // 範囲外
            if(current_width+char_width > bubble.width){
                lines_info.push({line: current_line, width: current_width});
                current_line = [];
                current_width = 0;
            }

            // 文字の接続
            current_line.push(match);
            current_width += char_width;

            // 改行コード
            if(match[3]==="\n"){
                lines_info.push({line: current_line, width: current_width});
                current_line = [];
                current_width = 0;
            }
        }

        // 最後の行を追加
        if(current_line.length > 0){
            lines_info.push({line: current_line, width: current_width});
            current_line = [];
            current_width = 0;
        }

        // 範囲外の行を削除
        if(lines_info.length*font_size > bubble.height) lines_info = lines_info.slice(0, Math.ceil(bubble.height/font_size-1));

        let current_x = bubble.x;
        let current_y = bubble.y;
        ctx.font = `${font_size}px "Noto Sans JP, sans-serif"`;
        ctx.fillStyle = bubble.fill_style;
        ctx.strokeStyle = bubble.stroke_style;

        // 揃え位置の決定 y軸
        if(bubble.alignment_y === "up") current_y = bubble.y;
        if(bubble.alignment_y === "center") current_y = bubble.y + (bubble.height-lines_info.length*font_size)/2;
        if(bubble.alignment_y === "down") current_y = bubble.y + bubble.height - lines_info.length*font_size;
        
        // 各行の描画
        for(const line_info of lines_info){

            // 揃え位置の決定 x軸
            if(bubble.alignment_x === "left") current_x = bubble.x;
            if(bubble.alignment_x === "center") current_x = bubble.x + (bubble.width-line_info.width)/2;
            if(bubble.alignment_x === "right") current_x = bubble.x + bubble.width - line_info.width;

            for(const match of line_info.line){

                // カスタム絵文字
                if(match[1]){
                    const custom_emoji = await loadImage(`https://cdn.discordapp.com/emojis/${match[1]}.png`);
                    ctx.drawImage(custom_emoji, current_x, current_y, font_size, font_size);
                    current_x += font_size;
                }

                // Unicode絵文字
                if(match[2]){
                    const unicode_emoji_url = `https://cdn.jsdelivr.net/gh/jdecked/twemoji@latest/assets/72x72/${twemoji.convert.toCodePoint(match[2])}.png`;
                    try {
                        const unicode_emoji = await loadImage(unicode_emoji_url);
                        ctx.drawImage(unicode_emoji, current_x, current_y, font_size, font_size);
                        current_x += font_size;
                    }catch(e){
                        // ロード失敗時は通常のテキストとして描画
                        ctx.strokeText(match[2], current_x, current_y + font_size);
                        ctx.fillText(match[2], current_x, current_y + font_size);
                        current_x += ctx.measureText(match[2]).width;
                    }
                }

                // 任意の1文字
                if(match[3]){
                    const char = match[3];
                    ctx.strokeText(char, current_x, current_y+font_size);
                    ctx.fillText(char, current_x, current_y+font_size);
                    current_x += ctx.measureText(char).width;
                }
            }

            current_y += font_size;
        }

        return;
    }catch(e){
        throw new Error(`gyotaku.js => writeSentence() \n ${e}`);
    }
}

// 引用魚拓作成
async function createQuote(sentence, color, user, time, map){
    try{
        const result = {
            property : null,
            base64 : null
        };
        
        // 魚拓情報の取得
        for(const element of map.get("gyotaku_property_json")) if(element.color === color) result.property = element;
        if(!result.property) for(const element of map.get("gyotaku_property_json")) if(element.color === "⬛") result.property = element;

        const canvas_info = result.property.canvas;
        const filter_info = result.property.filter;
        const content_info = result.property.content;
        const author_info = result.property.author;
        const date_info = result.property.date;

        const canvas_width = 1920;
        const canvas_height = 1080;
        const content_font_size = 96;
        const author_font_size = 72;
        const date_font_size = 48;
        
        // キャンバスの作成
        const canvas = createCanvas(canvas_width, canvas_height);
        const ctx = canvas.getContext("2d");
        ctx.fillStyle = "#FFFFFF";
        ctx.fillRect(0, 0, canvas_width, canvas_height);

        // アイコンを描画
        const icon_x = (canvas_width*2/5-canvas_height)/2;
        const icon_y = 0;
        const icon_size = canvas_height;
        const org_icon = await loadImage(user.displayAvatarURL({extension: "png", size: 256}));
        ctx.drawImage(org_icon, icon_x, icon_y, icon_size, icon_size);
        
        // フィルター
        const ctx_icon = ctx.getImageData(icon_x, icon_y, icon_size, icon_size);
        const ctx_icon_data = ctx_icon.data;
        for(let i=0; i<ctx_icon_data.length; i+=4){
            const r = ctx_icon_data[i];
            const g = ctx_icon_data[i+1];
            const b = ctx_icon_data[i+2];
            const rgb_average = (r+g+b)/3;
            ctx_icon_data[i] = Math.min(rgb_average*filter_info.r, 255);
            ctx_icon_data[i+1] = Math.min(rgb_average*filter_info.g, 255);
            ctx_icon_data[i+2] = Math.min(rgb_average*filter_info.b, 255);
        }
        ctx.putImageData(ctx_icon, icon_x, icon_y);

        // グラデーション背景を描画
        const gradient = ctx.createRadialGradient(0, canvas_height/2, 0, 0,  canvas_height/2,  canvas_width*2/5);
        gradient.addColorStop(0, canvas_info.gra_start);
        gradient.addColorStop(1, canvas_info.gra_end);
        ctx.fillStyle = gradient;
        ctx.fillRect(0, 0, canvas_width, canvas_height);

        // 文字入れ
        const content_bubble = {"x": canvas_width*2/5, "y": 0, "width": canvas_width*3/5, "height": canvas_height-(author_font_size*3/2+date_font_size*3/2), "font_size": content_font_size, "alignment_x": "center", "alignment_y": "center", "fill_style": content_info.main_color, "stroke_style": content_info.sub_color};
        const author_bubble = {"x": canvas_width*2/5, "y": canvas_height-(author_font_size*3/2+date_font_size*3/2), "width": canvas_width*3/5, "height": author_font_size*3/2, "font_size": author_font_size, "alignment_x": "center", "alignment_y": "center", "fill_style": author_info.main_color, "stroke_style": author_info.sub_color};
        const date_bubble = {"x": canvas_width*2/5, "y": canvas_height-date_font_size*3/2, "width": canvas_width*3/5, "height": date_font_size*3/2, "font_size": date_font_size, "alignment_x": "right", "alignment_y": "center", "fill_style": date_info.main_color, "stroke_style": date_info.sub_color};
        await writeSentence(ctx, sentence, content_bubble);
        await writeSentence(ctx, `- ${user.displayName}`, author_bubble);
        await writeSentence(ctx, `${time.year}-${time.month}-${time.date}`, date_bubble);

        result.base64 = canvas.toBuffer("image/png").toString("base64");
        
        return result;
        
    }catch(e){
        throw new Error(`gyotaku.js => createQuote() \n ${e}`);
    }
}