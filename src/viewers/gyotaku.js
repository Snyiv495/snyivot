/*****************
    gyotaku.js
    スニャイヴ
    2026/08/16
*****************/

module.exports = {
    exe : execute,
    autoComplete : autoComplete
}

const gui = require("../core/gui");
const utils = require("../core/utils");
const gyotaku = require("../features/gyotaku");

// 引用魚拓
async function quote(trigger, map){
    try{
        // ロード画面
        const roading = await utils.sendGUI(utils.getChannelObj(trigger), gui.create(map, "gyotaku_quote_roading"));
        
        const input_id = utils.getArgValue(trigger, "id");
        const input_color = utils.getArgValue(trigger, "color");
        const make_user = utils.getUserObj(trigger);

        let message = null;
        let result = null;

        // 魚拓作成
        try{
            message = (await trigger.channel.messages.fetch(input_id));
            result = await gyotaku.make(message.cleanContent, input_color, utils.getUserObj(message), utils.getDate(message), map);
        }catch(e){
            await utils.sendGUI(trigger, gui.create(map, "gyotaku_quote_error"));
            await roading.delete().catch((e) => {});
            return;
        };

        // 魚拓送信
        if(utils.isInteraction(trigger)) await utils.sendGUI(trigger, gui.create(map, "gyotaku"));
        await utils.sendGUI(roading, gui.create(map, "gyotaku_quote",
            {
                "{{__GYOTAKU_NAME__}}" : result.property.name,
                "{{__GYOTAKU_BASE64__}}" : result.base64,
                "{{__MAKE_USER_NAME__}}" : make_user.displayName,
                "{{__MAKE_USER_ICON__}}" : make_user.displayAvatarURL()
            }
        ));

        return;

    }catch(e){
        throw new Error(`gyotaku.js => quote() \n ${e}`);
    }
}

// 自作魚拓
async function self(trigger, map){
    try{
        // ロード画面
        const roading = await utils.sendGUI(utils.getChannelObj(trigger), gui.create(map, "gyotaku_self_roading"));
        
        const input_sentence = utils.getArgValue(trigger, "sentence");
        const input_color = utils.getArgValue(trigger, "color");
        const make_user = utils.getUserObj(trigger);

        let result = null;

        // 魚拓作成
        try{
            result = await gyotaku.make(input_sentence, input_color, make_user, utils.getDate(trigger), map);
        }catch(e){
            await utils.sendGUI(trigger, gui.create(map, "gyotaku_self_error"));
            await roading.delete().catch((e) => {});
            return;
        };

        // 魚拓送信
        if(utils.isInteraction(trigger)) await utils.sendGUI(trigger, gui.create(map, "gyotaku"));
        await utils.sendGUI(roading, gui.create(map, "gyotaku_self",
            {
                "{{__GYOTAKU_NAME__}}" : result.property.name,
                "{{__GYOTAKU_BASE64__}}" : result.base64,
                "{{__MAKE_USER_NAME__}}" : make_user.displayName,
                "{{__MAKE_USER_ICON__}}" : make_user.displayAvatarURL()
            }
        ));

        return;

    }catch(e){
        throw new Error(`gyotaku.js => self() \n ${e}`);
    }
}

// color選択肢の設定
async function setColors(interaction, map){
    try{
        const discord_menu_max = 25;
        const gyotaku_property = map.get("gyotaku_property_json");
        const focus_opt = interaction.options.getFocused(true);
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

        // 延期の送信
        if(utils.isInteraction(trigger) && !system_id.includes("modal")){
            await utils.sendDefer(trigger);
        }

        // 引用魚拓
        if(system_id === "gyotaku_quote"){
            await quote(trigger, map);
            return;
        }

        // 自作魚拓
        if(system_id === "gyotaku_self"){
            await self(trigger, map);
            return;
        }
        
        // モーダルの送信
        if(system_id.includes("modal")){
            await utils.sendModal(trigger, gui.create(map, system_id));
            await utils.sendGUI(trigger, gui.create(map, "gyotaku"));
            return;
        }

        // GUI送信
        await utils.sendGUI(trigger, gui.create(map, system_id));
        
        return;

    }catch(e){
        throw new Error(`gyotaku.js => execute() \n ${e}`);
    }

    throw new Error(`gyotaku.js => execute() \n not define system id : ${utils.getSystemId(trigger)}`);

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