# Rakushoku v3.11.6 – အစားအသောက်ပုံကို Pixabay တစ်ခုတည်းသုံးခြင်း

- `PIXABAY_API_KEY` ရှိလျှင် အစားအသောက်ပုံကို Pixabay မှသာ ရှာမည်။
- Gemini Image API နှင့် BytePlus Seedream ကို ပုံအတွက် fallback အဖြစ် မခေါ်တော့ပါ။
- Pixabay မှ ပုံမရလျှင် သို့မဟုတ် API Key မရှိလျှင် App ထဲက Local Image ကို fallback အဖြစ် သုံးမည်။
- Gemini ကို အစားအစာအကြံပြုချက်နှင့် Recipe ထုတ်ရန် ဆက်သုံးနိုင်သည်။ ဒီပြင်ဆင်မှုက Image Generation ကိုသာ ပိတ်ထားခြင်းဖြစ်သည်။

`.env` ကို ZIP ထဲမထည့်ထားပါ။ မူလ `.env` ထဲတွင် `PIXABAY_API_KEY=သင့်_key` ထည့်ထားပါ။ API Key ကို မမျှဝေပါနှင့်။
