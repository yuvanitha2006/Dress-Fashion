import React from 'react'
import ReactDOM from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import App from './App'
import { AuthProvider } from './context/AuthContext'
import { ShoppingProvider } from './context/ShoppingContext'
import './styles.css'

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode><BrowserRouter><AuthProvider><ShoppingProvider><App /></ShoppingProvider></AuthProvider></BrowserRouter></React.StrictMode>,
)
