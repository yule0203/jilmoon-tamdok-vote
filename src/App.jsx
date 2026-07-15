import { useState, useEffect, useRef } from 'react'
import { io } from 'socket.io-client'
import './App.css'

function App() {
  const [user, setUser] = useState(null)
  const [role, setRole] = useState(null)
  const [serverState, setServerState] = useState({ settings: {}, groups: {}, users: {} })
  const socketRef = useRef(null)

  useEffect(() => {
    const host = window.location.hostname
    const socket = io(`${window.location.protocol}//${host}:3001`)
    socketRef.current = socket

    socket.on('state-update', (state) => {
      setServerState(state)
    })

    socket.on('kicked', () => {
      alert('관리자에 의해 퇴장되었습니다.')
      setUser(null)
      setRole(null)
    })

    socket.on('register-error', (msg) => {
      alert(msg)
      setUser(null)
      setRole(null)
    })

    socket.on('connect_error', () => {
      console.warn('Socket.IO connect failed. 실시간 서버를 확인하세요.')
    })

    return () => socket.disconnect()
  }, [])

  const handleRegister = (userInfo, userRole) => {
    setUser(userInfo)
    setRole(userRole)
    if (socketRef.current) {
      socketRef.current.emit('register-user', { ...userInfo, role: userRole })
    }
  }

  const { groups, settings } = serverState
  const groupKeys = Object.keys(groups)
  
  let allFull = false
  if (groupKeys.length > 0) {
    const allSubmitted = groupKeys.every(g => groups[g].isSubmitted)
    const allCapacityFull = groupKeys.every(g => {
      const leaderCount = groups[g].leader ? 1 : 0
      const memberCount = groups[g].members ? groups[g].members.length : 0
      return (leaderCount + memberCount) >= (settings.maxMembersPerGroup || 4)
    })
    allFull = allSubmitted && allCapacityFull
  }

  if (!user) {
    return <Registration onRegister={handleRegister} />
  }

  if (allFull && role !== 'admin') {
    return <FinalResultScreen user={user} serverState={serverState} socket={socketRef.current} />
  }

  return (
    <>
      {role === 'admin' && <AdminDashboard serverState={serverState} socket={socketRef.current} />}
      {role === 'leader' && <LeaderInterface user={user} serverState={serverState} socket={socketRef.current} />}
      {role === 'member' && <MemberInterface user={user} serverState={serverState} socket={socketRef.current} />}
    </>
  )
}

function Registration({ onRegister }) {
  const [grade, setGrade] = useState('')
  const [number, setNumber] = useState('')
  const [name, setName] = useState('')
  const [group, setGroup] = useState('')
  const [role, setRole] = useState('member')
  const [adminPw, setAdminPw] = useState('')

  const handleSubmit = (e) => {
    e.preventDefault()
    if (role === 'admin') {
      if (adminPw !== '1952') {
        alert('비밀번호가 틀렸습니다.')
        return
      }
      onRegister({ name: '관리자' }, 'admin')
      return
    }

    if (!grade || !number || !name) {
      alert('모든 정보를 입력해주세요.')
      return
    }
    if (role === 'leader' && !group) {
      alert('모둠지기는 배정된 모둠을 입력해야 합니다.')
      return
    }

    onRegister({ grade, number, name, group }, role)
  }

  return (
    <div className="container">
      <h1>학생 등록</h1>
      <form onSubmit={handleSubmit}>
        <div style={{ marginBottom: '1rem', display: 'flex', justifyContent: 'center', gap: '15px' }}>
          <label><input type="radio" value="member" checked={role === 'member'} onChange={(e) => setRole(e.target.value)} style={{width: 'auto', display: 'inline'}} /> 일반 참여자</label>
          <label><input type="radio" value="leader" checked={role === 'leader'} onChange={(e) => setRole(e.target.value)} style={{width: 'auto', display: 'inline'}} /> 모둠지기</label>
          <label><input type="radio" value="admin" checked={role === 'admin'} onChange={(e) => setRole(e.target.value)} style={{width: 'auto', display: 'inline'}} /> 관리자</label>
        </div>
        {role === 'admin' ? (
          <input type="password" placeholder="관리자 비밀번호" value={adminPw} onChange={e => setAdminPw(e.target.value)} />
        ) : (
          <>
            <input placeholder="학년" value={grade} onChange={e => setGrade(e.target.value)} />
            <input placeholder="번호" value={number} onChange={e => setNumber(e.target.value)} />
            <input placeholder="이름" value={name} onChange={e => setName(e.target.value)} />
            {role === 'leader' && <input placeholder="배정된 모둠 (번호)" value={group} onChange={e => setGroup(e.target.value)} />}
          </>
        )}
        <button type="submit">입장하기</button>
      </form>
    </div>
  )
}

function AdminDashboard({ serverState, socket }) {
  const { groups, settings } = serverState
  
  const handleKick = (socketId) => {
    if (confirm('이 학생을 강퇴하시겠습니까?')) {
      socket.emit('admin-kick-user', socketId)
    }
  }

  return (
    <div className="container" style={{ maxWidth: '800px' }}>
      <h1>관리자 대시보드</h1>
      <div style={{ marginBottom: '1rem', padding: '1rem', background: 'rgba(255,255,255,0.1)', borderRadius: '10px' }}>
        <h3>설정</h3>
        <p>최대 모둠 개수: {settings.maxGroups || 8}개</p>
        <button onClick={() => {
           const maxG = prompt('최대 허용할 모둠 개수를 입력하세요', settings.maxGroups || 8)
           if (maxG) socket.emit('admin-update-settings', { maxGroups: parseInt(maxG) })
        }}>모둠 개수 변경</button>
        
        <p style={{ marginTop: '10px' }}>현재 모둠 정원: {settings.maxMembersPerGroup || 4}명 (모둠지기 포함)</p>
        <button onClick={() => {
           const maxM = prompt('변경할 정원을 입력하세요', settings.maxMembersPerGroup || 4)
           if (maxM) socket.emit('admin-update-settings', { maxMembersPerGroup: parseInt(maxM) })
        }}>정원 변경</button>
        
        <button style={{ marginLeft: '10px', background: '#d32f2f' }} onClick={() => {
           if (confirm('모든 정보(사용자, 모둠 등)를 완전히 초기화하시겠습니까? (복구 불가)')) {
             socket.emit('admin-reset-all')
           }
        }}>전체 초기화</button>
        <button style={{ marginLeft: '10px', background: '#f44336' }} onClick={() => {
           if (confirm('모든 투표와 질문 상태를 초기화하시겠습니까? (모둠지기는 유지됨)')) {
             socket.emit('admin-reset-session')
           }
        }}>세션 초기화</button>
      </div>

      <div className="vote-results">
        {Object.keys(groups).map(g => {
          const group = groups[g]
          const members = group.members || []
          return (
            <div key={g} className="group-result" style={{ background: 'rgba(0,0,0,0.3)', padding: '1rem', marginBottom: '1rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <h3 style={{ margin: 0 }}>{g}모둠 (질문: {group.isSubmitted ? '완료' : '대기중'})</h3>
                <button onClick={() => {
                  if (confirm(`${g}모둠을 정말 삭제하시겠습니까? (모둠지기와 참여자는 모두 강퇴됩니다)`)) {
                    socket.emit('admin-delete-group', g)
                  }
                }} style={{ background: '#d32f2f', padding: '5px 10px', margin: 0, fontSize: '0.9rem' }}>모둠 삭제</button>
              </div>
              <p style={{ marginTop: '10px' }}>{group.question || '(질문 없음)'}</p>
              <ul style={{ listStyle: 'none', padding: 0, marginTop: '10px' }}>
                {group.leader && <li style={{ margin: '5px 0', padding: '8px', background: 'rgba(255,255,255,0.1)', borderRadius: '5px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span>👑 [모둠지기] {group.leader.grade}-{group.leader.number} {group.leader.name}</span>
                  <button onClick={() => handleKick(group.leader.socketId)} style={{ padding: '4px 8px', margin: 0, fontSize: '0.8rem', background: '#f44336' }}>강퇴</button>
                </li>}
                {members.map((m, i) => (
                  <li key={i} style={{ margin: '5px 0', padding: '8px', background: 'rgba(255,255,255,0.05)', borderRadius: '5px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span>👤 {m.grade}-{m.number} {m.name}</span>
                    <button onClick={() => handleKick(m.socketId)} style={{ padding: '4px 8px', margin: 0, fontSize: '0.8rem', background: '#f44336' }}>강퇴</button>
                  </li>
                ))}
              </ul>
            </div>
          )
        })}
      </div>
    </div>
  )
}

function LeaderInterface({ user, serverState, socket }) {
  const { groups } = serverState
  const myGroup = groups[user.group]
  const [question, setQuestion] = useState('')

  useEffect(() => {
    if (myGroup && !myGroup.isSubmitted) {
      setQuestion(myGroup.question || '')
    }
  }, [myGroup])

  const handleSubmit = () => {
    if (!question) return alert('질문을 입력하세요.')
    socket.emit('submit-question', { groupName: user.group, question })
  }

  const handleCancel = () => {
    socket.emit('cancel-question', { groupName: user.group })
  }

  return (
    <div className="container">
      <h1>모둠지기 인터페이스</h1>
      <p>환영합니다, {user.name} (모둠: {user.group})</p>
      
      {myGroup?.isSubmitted ? (
        <div style={{ padding: '1rem', background: 'rgba(76, 175, 80, 0.2)', borderRadius: '10px' }}>
          <h3>질문 제출 완료</h3>
          <p style={{ fontSize: '1.2em', fontWeight: 'bold' }}>{myGroup.question}</p>
          <button onClick={handleCancel}>수정하기</button>
          <p style={{ marginTop: '1rem' }}>다른 모둠의 질문이 모두 제출되고 투표가 끝날 때까지 대기해주세요.</p>
        </div>
      ) : (
        <div>
          <input
            placeholder="우리 모둠의 질문을 입력하세요"
            value={question}
            onChange={e => setQuestion(e.target.value)}
          />
          <button onClick={handleSubmit}>입력 완료</button>
        </div>
      )}

      <h2 style={{ marginTop: '2rem' }}>현재 상황</h2>
      <div className="vote-results">
        {Object.keys(groups).map(g => {
          if (g === user.group) return null;
          const group = groups[g]
          return (
             <div key={g} className="group-result" style={{ opacity: 0.8 }}>
               <h3>{g}모둠 {group.isSubmitted ? '✅' : '⏳'}</h3>
               <p>{group.isSubmitted ? group.question : '질문 작성 중...'}</p>
               <p>인원: {(group.leader ? 1 : 0) + (group.members?.length || 0)}명</p>
               {group.members && group.members.length > 0 && (
                 <ul style={{ listStyle: 'none', padding: 0, marginTop: '10px', fontSize: '0.9em', color: '#ddd' }}>
                   {group.members.map((m, i) => <li key={i}>{m.grade}-{m.number} {m.name}</li>)}
                 </ul>
               )}
             </div>
          )
        })}
      </div>
    </div>
  )
}

function MemberInterface({ user, serverState, socket }) {
  const { groups, settings } = serverState
  const [selectedGroup, setSelectedGroup] = useState(null)

  const groupKeys = Object.keys(groups)
  const allSubmitted = groupKeys.length > 0 && groupKeys.every(g => groups[g].isSubmitted)

  let myJoinedGroup = null
  for (let g of groupKeys) {
    if (groups[g].members?.find(m => m.socketId === socket.id)) {
      myJoinedGroup = g
      break
    }
  }

  const handleJoin = (g) => {
    socket.emit('join-group', g)
    setSelectedGroup(null)
  }

  const handleLeave = (g) => {
    socket.emit('leave-group', g)
  }

  if (!allSubmitted) {
    return (
      <div className="container">
        <h1>대기 중...</h1>
        <p>모든 모둠지기가 질문 입력을 완료할 때까지 기다려주세요.</p>
      </div>
    )
  }

  return (
    <div className="container" style={{ maxWidth: '800px' }}>
      <h1>투표하기</h1>
      <p>원하는 질문을 선택해 투표(참여)하세요.</p>
      
      {myJoinedGroup && (
        <div style={{ marginBottom: '1rem', padding: '1.5rem', background: 'rgba(255,255,255,0.15)', borderRadius: '10px' }}>
           <h3>현재 선택한 모둠: {myJoinedGroup}모둠</h3>
           <p style={{ fontSize: '1.2em', fontWeight: 'bold' }}>{groups[myJoinedGroup].question}</p>
           <button onClick={() => handleLeave(myJoinedGroup)} style={{ background: '#FF9800' }}>투표 취소 (다른 모둠 선택)</button>
        </div>
      )}

      {!myJoinedGroup && (
        <div className="vote-results">
          {groupKeys.map(g => {
            const group = groups[g]
            const currentCount = (group.leader ? 1 : 0) + (group.members?.length || 0)
            const maxCount = settings.maxMembersPerGroup || 4
            const isFull = currentCount >= maxCount
            
            return (
              <div 
                key={g} 
                className={`group-result ${isFull ? 'full' : 'available'}`}
                style={{ 
                  background: isFull ? 'rgba(244, 67, 54, 0.4)' : 'rgba(76, 175, 80, 0.4)',
                  cursor: isFull ? 'not-allowed' : 'pointer',
                  border: isFull ? '2px solid rgba(244, 67, 54, 0.8)' : '2px solid rgba(76, 175, 80, 0.8)'
                }}
                onClick={() => { if (!isFull) setSelectedGroup(g) }}
              >
                <h3>{g}모둠 (정원: {currentCount}/{maxCount})</h3>
                <p style={{ fontSize: '1.1em', fontWeight: 'bold' }}>{group.question}</p>
                {isFull && <p style={{ color: '#ffb3b3', fontWeight: 'bold' }}>정원 마감</p>}
              </div>
            )
          })}
        </div>
      )}

      {selectedGroup && (
         <div className="modal-overlay" onClick={() => setSelectedGroup(null)}>
           <div className="modal-content" onClick={e => e.stopPropagation()}>
             <h2 style={{ color: '#333' }}>{selectedGroup}모둠 투표</h2>
             <p style={{ color: '#333', fontSize: '1.2em', fontWeight: 'bold' }}>{groups[selectedGroup].question}</p>
             <hr style={{ margin: '15px 0', borderColor: '#eee' }} />
             <p style={{ color: '#555' }}><strong>모둠지기:</strong> {groups[selectedGroup].leader?.grade}-{groups[selectedGroup].leader?.number} {groups[selectedGroup].leader?.name}</p>
             <div style={{ color: '#555' }}>
               <strong>현재 참여자:</strong>
               <ul style={{ paddingLeft: '20px', marginTop: '5px' }}>
                 {groups[selectedGroup].members?.map((m, i) => <li key={i}>{m.grade}-{m.number} {m.name}</li>)}
               </ul>
             </div>
             <div style={{ marginTop: '2rem' }}>
               <button onClick={() => handleJoin(selectedGroup)} style={{ width: '100%', marginBottom: '10px' }}>투표 확인 (이 모둠으로 결정)</button>
               <button onClick={() => setSelectedGroup(null)} style={{ width: '100%', background: '#9E9E9E' }}>취소</button>
             </div>
           </div>
         </div>
      )}
    </div>
  )
}

function FinalResultScreen({ user, serverState, socket }) {
  const { groups } = serverState
  
  let myGroup = null
  for (let g of Object.keys(groups)) {
    if (groups[g].leader?.socketId === socket.id) myGroup = groups[g]
    if (groups[g].members?.find(m => m.socketId === socket.id)) myGroup = groups[g]
  }

  if (!myGroup) {
    return <div className="container"><h2>결과를 불러올 수 없습니다.</h2></div>
  }

  return (
    <div className="container final-result-container" style={{ background: 'linear-gradient(135deg, #FFD700 0%, #FF8C00 100%)', color: '#000', maxWidth: '800px', border: 'none', boxShadow: '0 15px 35px rgba(0,0,0,0.5)' }}>
      <h1 style={{ color: '#fff', textShadow: '0 2px 4px rgba(0,0,0,0.5)' }}>🎉 최종 매칭 결과 🎉</h1>
      <div style={{ background: 'rgba(255,255,255,0.95)', padding: '2.5rem', borderRadius: '15px', color: '#333' }}>
        <h2 style={{ color: '#E65100', marginBottom: '1rem' }}>우리가 탐독할 질문</h2>
        <p style={{ fontSize: '1.8em', fontWeight: 'bold', margin: '1.5rem 0', wordBreak: 'break-word', borderBottom: '2px solid #eee', paddingBottom: '1.5rem' }}>"{myGroup.question}"</p>
        
        <h3 style={{ color: '#333' }}>구성원 명단</h3>
        <div style={{ background: '#f5f5f5', padding: '1.5rem', borderRadius: '10px', marginTop: '1rem' }}>
          <p style={{ fontSize: '1.2em', marginBottom: '10px' }}>👑 <strong>모둠지기:</strong> {myGroup.leader?.grade}-{myGroup.leader?.number} {myGroup.leader?.name}</p>
          <ul style={{ listStyle: 'none', padding: 0, margin: 0 }}>
            {myGroup.members?.map((m, i) => (
               <li key={i} style={{ fontSize: '1.2em', padding: '5px 0' }}>👤 {m.grade}-{m.number} {m.name}</li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  )
}

export default App