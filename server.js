import express from 'express'
import { createServer } from 'http'
import { Server } from 'socket.io'

const app = express()
const httpServer = createServer(app)
const io = new Server(httpServer, {
  cors: {
    origin: '*',
    methods: ['GET', 'POST']
  }
})

let settings = {
  maxGroups: 8,
  maxMembersPerGroup: 4
}
let users = {} 
let groups = {} 

function broadcastState() {
  io.emit('state-update', { settings, groups, users })
}

io.on('connection', (socket) => {
  console.log('Client connected:', socket.id)
  socket.emit('state-update', { settings, groups, users })

  socket.on('register-user', (user) => {
    users[socket.id] = { ...user, socketId: socket.id }
    
    if (user.role === 'leader' && user.group) {
      if (!groups[user.group]) {
        if (Object.keys(groups).length >= (settings.maxGroups || 8)) {
          socket.emit('register-error', '최대 모둠 개수를 초과하여 새 모둠을 만들 수 없습니다.')
          delete users[socket.id]
          return
        }
        groups[user.group] = {
          leader: users[socket.id],
          question: '',
          isSubmitted: false,
          members: []
        }
      } else {
        if (groups[user.group].leader) {
          socket.emit('register-error', '해당 모둠에는 이미 모둠지기가 존재합니다.')
          delete users[socket.id]
          return
        }
        groups[user.group].leader = users[socket.id]
      }
    }
    broadcastState()
  })

  socket.on('submit-question', ({ groupName, question }) => {
    if (groups[groupName]) {
      groups[groupName].question = question
      groups[groupName].isSubmitted = true
      broadcastState()
    }
  })

  socket.on('cancel-question', ({ groupName }) => {
    if (groups[groupName]) {
      groups[groupName].isSubmitted = false
      broadcastState()
    }
  })

  socket.on('join-group', (groupName) => {
    const user = users[socket.id]
    if (!user) return

    Object.keys(groups).forEach(g => {
      groups[g].members = groups[g].members.filter(m => m.socketId !== socket.id)
    })

    if (groupName && groups[groupName]) {
      const currentCount = 1 + groups[groupName].members.length
      if (currentCount < settings.maxMembersPerGroup) {
        groups[groupName].members.push(user)
      }
    }
    broadcastState()
  })

  socket.on('leave-group', (groupName) => {
    if (groups[groupName]) {
      groups[groupName].members = groups[groupName].members.filter(m => m.socketId !== socket.id)
      broadcastState()
    }
  })

  socket.on('admin-kick-user', (targetSocketId) => {
    if (users[targetSocketId]) {
      Object.keys(groups).forEach(g => {
        groups[g].members = groups[g].members.filter(m => m.socketId !== targetSocketId)
        if (groups[g].leader?.socketId === targetSocketId) {
           groups[g].leader = null
        }
      })
      delete users[targetSocketId]
      io.to(targetSocketId).emit('kicked')
      broadcastState()
    }
  })

  socket.on('admin-delete-group', (groupName) => {
    if (groups[groupName]) {
      const group = groups[groupName]
      if (group.leader) {
        io.to(group.leader.socketId).emit('kicked')
        delete users[group.leader.socketId]
      }
      if (group.members) {
        group.members.forEach(m => {
          io.to(m.socketId).emit('kicked')
          delete users[m.socketId]
        })
      }
      delete groups[groupName]
      broadcastState()
    }
  })

  socket.on('admin-reset-session', () => {
    Object.keys(groups).forEach(g => {
      groups[g].question = ''
      groups[g].isSubmitted = false
      groups[g].members = []
    })
    broadcastState()
  })

  socket.on('admin-reset-all', () => {
    groups = {}
    socket.broadcast.emit('kicked')
    
    const newUsers = {}
    if (users[socket.id]) {
      newUsers[socket.id] = users[socket.id]
    }
    users = newUsers
    
    broadcastState()
  })

  socket.on('admin-update-settings', (newSettings) => {
    settings = { ...settings, ...newSettings }
    broadcastState()
  })

  socket.on('disconnect', () => {
    console.log('Client disconnected:', socket.id)
    const user = users[socket.id]
    if (user) {
      Object.keys(groups).forEach(g => {
        groups[g].members = groups[g].members.filter(m => m.socketId !== socket.id)
        if (groups[g].leader?.socketId === socket.id) {
           groups[g].leader = null
        }
      })
      delete users[socket.id]
      broadcastState()
    }
  })
})

const PORT = process.env.PORT || 3001
httpServer.listen(PORT, () => {
  console.log(`Socket.IO server running on http://localhost:${PORT}`)
})
