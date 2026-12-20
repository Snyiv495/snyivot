/*****************
    gyotaku.js
    スニャイヴ
    2026/12/20
*****************/

module.exports = {
    exe : execute,
    autoComplete : autoComplete
}

const gui = require("../core/gui");
const utils = require("../core/utils");
const gyotaku = require("../features/gyotaku");

const discord_menu_max = 25;

// 引用魚拓
async function quote(trigger, map){
    try{
        // 情報の取得
        const input_id = utils.getArgValue(trigger, "id");
        const input_color = utils.getArgValue(trigger, "color");
        const creator = utils.getUserObj(trigger);
        const is_interaction = utils.isInteraction(trigger);

        let message = null;
        let roading = null;
        let result = null;

        try{
            // メッセージの取得
            message = (await trigger.channel.messages.fetch(input_id));
                
            // ロード画面
            if(message.author.id === message.client.user.id){
                roading = await message.reply(gui.create(map, "gyotaku_roading"));
            }
            if(message.author.id !== message.client.user.id){
                roading = await utils.sendGUI(message, gui.create(map, "gyotaku_roading"));
            }
            
            // メッセージの確認
            if(!message.cleanContent){
                await utils.sendGUI(trigger, gui.create(map, "gyotaku_error_nocontent",
                    {
                        "{{__COMPONENTS__}}" : is_interaction ? "display" : "hide",
                    }
                ));
                await roading.delete().catch(() => {});
                return;
            }

            // 引用魚拓作成
            result = await gyotaku.createQuote(message.cleanContent, input_color, utils.getUserObj(message), utils.getDate(message), map);
            
        }catch(e){
            await utils.sendGUI(trigger, gui.create(map, "gyotaku_error_id",
                {
                    "{{__COMPONENTS__}}" : is_interaction ? "display" : "hide",
                }
            ));
            await roading.delete().catch(() => {});
            return;
        };

        // 魚拓送信
        if(is_interaction) await utils.sendGUI(trigger, gui.create(map, "gyotaku"));
        await utils.sendGUI(roading, gui.create(map, "gyotaku_quote",
            {
                "{{__GYOTAKU_NAME__}}" : result.property.name,
                "{{__GYOTAKU_BASE64__}}" : result.base64,
                "{{__CREATOR_NAME__}}" : creator.displayName,
                "{{__CREATOR_ICON__}}" : creator.displayAvatarURL()
            }
        ));

        return;

    }catch(e){
        throw new Error(`gyotaku.js => quote() \n ${e}`);
    }
}

// color選択肢の設定
async function setColors(interaction, map){
    try{
        const gyotaku_property = map.get("gyotaku_property_json");
        const choices = new Array();

        // 利用可能な色の取得
        gyotaku_property.filter(element => choices.push(element.color));

        // 選択肢の送信
        await interaction.respond((choices.slice(0, discord_menu_max)).map(choice => ({name: choice, value: choice})));
        
        return;

    }catch(e){
        throw new Error(`gyotaku.js => setColors() \n ${e}`);
    }
}

// 魚拓実行
async function execute(trigger, map){
    try{
        const system_id = utils.getSystemId(trigger);

        // モーダルの送信
        if(system_id.startsWith("gyotaku_modal")){
            await utils.sendModal(trigger, gui.create(map, system_id));
            await utils.sendGUI(trigger, gui.create(map, "gyotaku"));
            return;
        }

        // 延期の送信
        if(utils.isInteraction(trigger)){
            await utils.sendDefer(trigger);
        }

        // 引用魚拓
        if(system_id === "gyotaku_quote"){
            await quote(trigger, map);
            return;
        }

        // GUI送信
        await utils.sendGUI(trigger, gui.create(map, system_id));
        
        return;

    }catch(e){
        throw new Error(`gyotaku.js => execute() \n ${e}`);
    }
}

// コマンド補助
async function autoComplete(interaction, map){
    try{
        const focus_opt = interaction.options.getFocused(true);

        // colorオプションの補助
        if(focus_opt.name === "color"){
            await setColors(interaction, map);
            return;
        }

    }catch(e){
        throw new Error(`gyotaku.js => autoComplete() \n ${e}`);
    }

    throw new Error(`gyotaku.js => autoComplete() \n not define option`);
}