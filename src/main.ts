import '@icon-park/vue-next/styles/index.css'
import '@fontsource/manrope/500.css'
import '@fontsource/manrope/600.css'
import '@fontsource/manrope/700.css'
import '@fontsource/inter/400.css'
import '@fontsource/inter/500.css'
import { createApp } from 'vue'
import App from './App.vue'
import { router } from './router'
import './styles/main.scss'
import './styles/admin.scss'

createApp(App).use(router).mount('#app')
